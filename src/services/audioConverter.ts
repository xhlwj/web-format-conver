import type { FFmpeg, LogEvent, ProgressEvent } from '@ffmpeg/ffmpeg'
import type { AudioConversionResult, AudioTaskOptions } from '../types/audio'
import {
  AUDIO_OUTPUT_META,
  buildAudioTranscodeJob,
  buildAudioQualityLabel,
  getAudioInputFormat,
  getAudioOutputName,
  isSupportedAudioFile,
} from '../utils/audio'

/** 全局复用的 ffmpeg.wasm 实例：首次转码时按需加载，后续任务直接复用。 */
let engine: FFmpeg | null = null
let enginePromise: Promise<FFmpeg> | null = null

function getEngineBaseUrl(): string {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
  return new URL(`${base}ffmpeg/`, window.location.origin).href
}

/**
 * ffmpeg-core.js / ffmpeg-core.wasm 的加载目录。
 * 配置了 VITE_FFMPEG_CORE_BASE（如 CDN 地址）时走远端，避免 30.7 MB 的 wasm 随站点一起分发（GitHub Pages 大陆访问极慢）；
 * worker.js 等轻量运行时始终与站点同源加载。
 */
function getCoreBaseUrl(): string {
  const remote = import.meta.env.VITE_FFMPEG_CORE_BASE?.trim()
  if (!remote) return getEngineBaseUrl()
  return remote.endsWith('/') ? remote : `${remote}/`
}

async function createEngine(): Promise<FFmpeg> {
  const { FFmpeg: FFmpegClass } = await import('@ffmpeg/ffmpeg')
  const instance = new FFmpegClass()
  const engineBase = getEngineBaseUrl()
  const coreBase = getCoreBaseUrl()

  try {
    await instance.load({
      coreURL: `${coreBase}ffmpeg-core.js`,
      wasmURL: `${coreBase}ffmpeg-core.wasm`,
      classWorkerURL: `${engineBase}worker.js`,
    })
  } catch (error) {
    instance.terminate()
    throw new Error('本地音频转码引擎加载失败，请刷新页面后重试', { cause: error })
  }
  return instance
}

function getEngine(): Promise<FFmpeg> {
  if (engine?.loaded) return Promise.resolve(engine)
  if (!enginePromise) {
    enginePromise = createEngine()
      .then((instance) => {
        engine = instance
        return instance
      })
      .catch((error) => {
        enginePromise = null
        throw error
      })
  }
  return enginePromise
}

async function safeDelete(target: FFmpeg, path: string): Promise<void> {
  try {
    await target.deleteFile(path)
  } catch {
    // 虚拟文件不存在或引擎已终止时无需处理
  }
}

function describeTranscodeFailure(detail: string): string {
  if (/does not contain any stream|matches no streams|Output file .* does not contain any stream/i.test(detail)) {
    return '无法解析该音频文件，请确认文件完整、未加密且包含可用的音频轨道'
  }
  if (/Invalid data|moov atom|could not find codec|Error opening|End of file|Invalid argument|Decoder .* not found/i.test(detail)) {
    return '无法解析该音频文件，请确认文件完整、未加密且格式受支持'
  }
  if (/memory|allocat|too large|out of bounds/i.test(detail)) {
    return '音频文件过大或浏览器内存不足，请尝试减小文件后重试'
  }
  if (/Unknown encoder|Encoder .* not found|not supported/i.test(detail)) {
    return '当前转码引擎不支持所选输出格式'
  }
  if (/Permission denied|FS error/i.test(detail)) {
    return '本地转码环境初始化失败，请刷新页面后重试'
  }
  return '音频转换失败，请确认文件完整且格式受支持'
}

export async function convertAudio(
  file: File,
  options: AudioTaskOptions,
  onProgress: (progress: number) => void,
): Promise<AudioConversionResult> {
  if (!isSupportedAudioFile(file)) throw new Error('仅支持常见音频格式（MP3、WAV、OGG、AAC、M4A、FLAC、OPUS、WMA、AIFF、AMR）')
  const inputFormat = getAudioInputFormat(file)
  if (!inputFormat) throw new Error('仅支持常见音频格式（MP3、WAV、OGG、AAC、M4A、FLAC、OPUS、WMA、AIFF、AMR）')
  if (file.size === 0) throw new Error('文件内容为空，无法转码')

  const meta = AUDIO_OUTPUT_META[options.format]
  const inputName = `input.${inputFormat}`
  const job = buildAudioTranscodeJob(inputName, options.format, options.quality)
  const logs: string[] = []
  let activeProgress: ((progress: number) => void) | null = null
  let maxReported = 0

  onProgress(4)
  let target: FFmpeg
  try {
    target = await getEngine()
  } catch (error) {
    throw error instanceof Error ? error : new Error('本地音频转码引擎加载失败，请刷新页面后重试')
  }
  onProgress(10)

  const onLog = (event: LogEvent) => {
    if (!event.message) return
    logs.push(event.message)
    if (logs.length > 80) logs.shift()
  }
  const onFfmpegProgress = (event: ProgressEvent) => {
    if (!activeProgress) return
    const ratio = Number.isFinite(event.progress) ? Math.max(0, Math.min(1, event.progress)) : 0
    if (ratio <= 0) return
    const mapped = Math.round(14 + ratio * 80)
    if (mapped > maxReported) {
      maxReported = mapped
      activeProgress(mapped)
    }
  }

  target.on('log', onLog)
  target.on('progress', onFfmpegProgress)
  activeProgress = (value) => onProgress(value)

  let written = false
  try {
    const inputBytes = new Uint8Array(await file.arrayBuffer())
    onProgress(12)
    await target.writeFile(inputName, inputBytes)
    written = true

    const exitCode = await target.exec(job.args)
    if (exitCode !== 0) {
      throw new Error(describeTranscodeFailure(logs.join('\n')))
    }

    const output = await target.readFile(job.outputName)
    const bytes = typeof output === 'string' ? new TextEncoder().encode(output) : output
    if (bytes.byteLength === 0) throw new Error('转码结果为空，请确认文件包含有效的音频内容')

    onProgress(98)
    const blob = new Blob([bytes], { type: meta.mime })
    return {
      blob,
      outputName: getAudioOutputName(file.name, options.format),
      note: buildAudioQualityLabel(inputFormat, options),
      icon: meta.icon,
    }
  } catch (error) {
    const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
    if (/[\u3400-\u9fff]/.test(raw)) throw error instanceof Error ? error : new Error(raw)
    const detail = [raw, ...logs].join('\n')
    if (/Invalid data|moov atom|could not find codec|Error opening|End of file|Invalid argument|Decoder .* not found|memory|allocat|too large|out of bounds|Unknown encoder|Encoder .* not found|not supported/i.test(detail)) {
      throw new Error(describeTranscodeFailure(detail))
    }
    throw new Error(describeTranscodeFailure(detail), { cause: error })
  } finally {
    activeProgress = null
    target.off('log', onLog)
    target.off('progress', onFfmpegProgress)
    if (written) await safeDelete(target, inputName)
    await safeDelete(target, job.outputName)
  }
}