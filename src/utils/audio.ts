import { getFileBaseName, getFileExtension } from './file'
import { getRawErrorMessage, hasChineseText } from './error'
import type {
  AudioInputFormat,
  AudioOutputFormat,
  AudioQuality,
  AudioTaskOptions,
} from '../types/audio'

export const AUDIO_LARGE_FILE_THRESHOLD = 80 * 1024 * 1024

export interface AudioOutputMeta {
  label: string
  /** 下拉选项中的简短名称 */
  optionLabel: string
  hint: string
  extension: string
  mime: string
  icon: string
  lossless: boolean
  /** 编码器名称，展示在任务备注与提示中 */
  codec: string
}

export const AUDIO_OUTPUT_META: Record<AudioOutputFormat, AudioOutputMeta> = {
  mp3: {
    label: 'MP3',
    optionLabel: 'MP3 · 通用格式',
    hint: '兼容性最佳，适合分享与播放',
    extension: 'mp3',
    mime: 'audio/mpeg',
    icon: 'lucide:audio-lines',
    lossless: false,
    codec: 'MP3',
  },
  wav: {
    label: 'WAV',
    optionLabel: 'WAV · 无损音频',
    hint: '无损输出，文件体积较大',
    extension: 'wav',
    mime: 'audio/wav',
    icon: 'lucide:audio-waveform',
    lossless: true,
    codec: 'PCM 16-bit',
  },
  ogg: {
    label: 'OGG',
    optionLabel: 'OGG · 开源压缩',
    hint: 'Vorbis 编码，体积与音质均衡',
    extension: 'ogg',
    mime: 'audio/ogg',
    icon: 'lucide:audio-lines',
    lossless: false,
    codec: 'Vorbis',
  },
  aac: {
    label: 'AAC',
    optionLabel: 'AAC · 高效压缩',
    hint: '输出 .m4a 容器，移动设备通用',
    extension: 'm4a',
    mime: 'audio/mp4',
    icon: 'lucide:audio-lines',
    lossless: false,
    codec: 'AAC',
  },
}

export const AUDIO_OUTPUT_ORDER: AudioOutputFormat[] = ['mp3', 'wav', 'ogg', 'aac']

export const AUDIO_QUALITY_META: Record<AudioQuality, { label: string; bitrate: number; vorbisQuality: number }> = {
  standard: { label: '标准 · 128 kbps', bitrate: 128, vorbisQuality: 4 },
  high: { label: '高品质 · 192 kbps', bitrate: 192, vorbisQuality: 6 },
  max: { label: '极高 · 320 kbps', bitrate: 320, vorbisQuality: 8 },
}

const AUDIO_QUALITY_GRADE: Record<AudioQuality, string> = {
  standard: '标准',
  high: '高品质',
  max: '极高',
}

export const AUDIO_QUALITY_ORDER: AudioQuality[] = ['standard', 'high', 'max']

export const AUDIO_INPUT_FORMATS: Record<AudioInputFormat, { label: string; extensions: string[] }> = {
  mp3: { label: 'MP3', extensions: ['mp3'] },
  wav: { label: 'WAV', extensions: ['wav', 'wave'] },
  ogg: { label: 'OGG', extensions: ['ogg', 'oga'] },
  aac: { label: 'AAC', extensions: ['aac'] },
  m4a: { label: 'M4A', extensions: ['m4a', 'mp4a'] },
  flac: { label: 'FLAC', extensions: ['flac'] },
  opus: { label: 'OPUS', extensions: ['opus'] },
  wma: { label: 'WMA', extensions: ['wma'] },
  aiff: { label: 'AIFF', extensions: ['aiff', 'aif', 'aifc'] },
  amr: { label: 'AMR', extensions: ['amr'] },
}

export const AUDIO_INPUT_ORDER: AudioInputFormat[] = ['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac', 'opus', 'wma', 'aiff', 'amr']

const EXTENSION_INPUT: Record<string, AudioInputFormat> = Object.fromEntries(
  AUDIO_INPUT_ORDER.flatMap((format) => AUDIO_INPUT_FORMATS[format].extensions.map((extension) => [extension, format])),
)

const MIME_INPUT: Record<string, AudioInputFormat> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mpeg3': 'mp3',
  'audio/x-mpeg-3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/vnd.wave': 'wav',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/vorbis': 'ogg',
  'audio/aac': 'aac',
  'audio/x-aac': 'aac',
  'audio/aacp': 'aac',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/opus': 'opus',
  'audio/x-ms-wma': 'wma',
  'audio/x-aiff': 'aiff',
  'audio/aiff': 'aiff',
  'audio/amr': 'amr',
}

const FORMAT_MIME: Record<AudioInputFormat, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  opus: 'audio/ogg',
  wma: 'audio/x-ms-wma',
  aiff: 'audio/aiff',
  amr: 'audio/amr',
}

/** input[type=file] 的 accept 值：扩展名 + MIME 双重覆盖 */
export const AUDIO_ACCEPT = [
  ...Object.keys(EXTENSION_INPUT).map((extension) => `.${extension}`),
  ...Object.keys(MIME_INPUT),
].join(',')

export const AUDIO_FORMAT_CHIPS: string[] = ['MP3', 'WAV', 'OGG', 'AAC', 'FLAC']

export function getAudioInputFormat(
  file: Pick<File, 'name' | 'type'>,
): AudioInputFormat | undefined {
  const extension = getFileExtension(file.name)
  if (extension && extension in EXTENSION_INPUT) return EXTENSION_INPUT[extension]
  const mime = (file.type || '').toLowerCase().split(';')[0].trim()
  return MIME_INPUT[mime]
}

export function isSupportedAudioFile(file: Pick<File, 'name' | 'type'>): boolean {
  return getAudioInputFormat(file) !== undefined
}

export function getAudioInputMime(format: AudioInputFormat): string {
  return FORMAT_MIME[format]
}

export function getAudioOutputName(fileName: string, format: AudioOutputFormat): string {
  return `${getFileBaseName(fileName)}.${AUDIO_OUTPUT_META[format].extension}`
}

export function getAudioQualityBitrate(quality: AudioQuality): number {
  return AUDIO_QUALITY_META[quality].bitrate
}

export interface FfmpegAudioJob {
  /** 输出文件在 Emscripten 虚拟文件系统中的名称（含扩展名） */
  outputName: string
  args: string[]
}

/**
 * 生成单次音频转码的 ffmpeg 参数。
 * 统一保留原始采样率与声道数，仅移除源元数据；WAV 输出 PCM 16-bit 无损，忽略码率档位。
 */
export function buildAudioTranscodeJob(
  inputName: string,
  outputFormat: AudioOutputFormat,
  quality: AudioQuality,
): FfmpegAudioJob {
  const meta = AUDIO_OUTPUT_META[outputFormat]
  const outputName = `output.${meta.extension}`
  const bitrate = `${getAudioQualityBitrate(quality)}k`
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputName, '-map', '0:a:0', '-map_metadata', '-1']

  if (outputFormat === 'wav') {
    args.push('-c:a', 'pcm_s16le')
  } else if (outputFormat === 'ogg') {
    // Vorbis 使用原生可变质量（VBR），低采样率音频固定码率容易导致编码器初始化失败
    args.push('-c:a', 'libvorbis', '-q:a', String(AUDIO_QUALITY_META[quality].vorbisQuality))
  } else {
    const encoder = outputFormat === 'mp3' ? 'libmp3lame' : 'aac'
    args.push('-c:a', encoder, '-b:a', bitrate)
    if (outputFormat === 'mp3') args.push('-id3v2_version', '3')
    if (outputFormat === 'aac') args.push('-movflags', '+faststart')
  }
  args.push(outputName)
  return { outputName, args }
}

export function buildAudioQualityLabel(inputFormat: AudioInputFormat | undefined, options: AudioTaskOptions): string {
  const meta = AUDIO_OUTPUT_META[options.format]
  if (meta.lossless) return `${meta.label} · PCM 16-bit 无损`
  const sameFormat = inputFormat === options.format || (options.format === 'aac' && inputFormat === 'm4a')
  const action = sameFormat ? '重新编码' : '转码'
  if (options.format === 'ogg') return `${action} OGG · ${AUDIO_QUALITY_GRADE[options.quality]}（VBR）`
  return `${action} ${meta.label} · ${getAudioQualityBitrate(options.quality)} kbps`
}

function matchAudioFailure(detail: string): string | undefined {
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
  return undefined
}

/** 将 ffmpeg 原始日志归约为面向用户的中文提示。 */
export function describeAudioFailure(detail: string): string {
  return matchAudioFailure(detail) ?? '音频转换失败，请确认文件完整且格式受支持'
}

/** 将 ffmpeg / 加载引擎等错误统一为中文提示，保留调用方主动抛出的中文信息。 */
export function getAudioErrorMessage(error: unknown, fallback = '音频转换失败，请重试'): string {
  const message = getRawErrorMessage(error)
  if (!message) return fallback
  if (hasChineseText(message)) return message
  return matchAudioFailure(message) ?? fallback
}