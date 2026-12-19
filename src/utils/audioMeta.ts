import { getAudioInputFormat } from './audio'

export interface WavFormatInfo {
  sampleRate: number
  channels: number
  bitsPerSample: number
  /** 每秒字节数，可直接用于按文件体积估算时长 */
  byteRate: number
}

/** 解析 WAV 文件头中的格式信息（仅读取前 4KB 即可覆盖 fmt 块）。 */
export function parseWavFormat(bytes: Uint8Array): WavFormatInfo | undefined {
  if (bytes.length < 12) return undefined
  const ascii = (start: number, length: number): string => {
    let text = ''
    for (let index = 0; index < length; index += 1) {
      text += String.fromCharCode(bytes[start + index] ?? 0)
    }
    return text
  }
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WAVE') return undefined

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const chunkId = ascii(offset, 4)
    const chunkSize = view.getUint32(offset + 4, true)
    const body = offset + 8
    if (chunkId === 'fmt ' && body + 16 <= bytes.length) {
      const channels = view.getUint16(body + 2, true)
      const sampleRate = view.getUint32(body + 4, true)
      const byteRate = view.getUint32(body + 8, true)
      const bitsPerSample = view.getUint16(body + 14, true)
      if (channels > 0 && sampleRate > 0) {
        return { sampleRate, channels, bitsPerSample, byteRate }
      }
      return undefined
    }
    // RIFF 块按 2 字节对齐，跳过当前块继续查找 fmt
    offset = body + chunkSize + (chunkSize % 2)
  }
  return undefined
}

export interface AudioSourceMeta {
  /** 源音频时长（秒） */
  duration?: number
  /** 仅 WAV 输入可直接从文件头读取采样率 */
  sampleRate?: number
  /** 仅 WAV 输入可直接从文件头读取声道数 */
  channels?: number
}

function probeAudioDuration(file: File): Promise<number | undefined> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve(undefined)
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = document.createElement('audio')
    let settled = false
    let timer: number | undefined

    const finish = (duration?: number): void => {
      if (settled) return
      settled = true
      if (timer !== undefined) window.clearTimeout(timer)
      audio.onloadedmetadata = null
      audio.onerror = null
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
      resolve(duration)
    }

    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined
      finish(duration)
    }
    audio.onerror = () => finish(undefined)
    // 个别编码（WMA / AMR 等）浏览器无法解析元数据，超时后按文件体积兜底估算
    timer = window.setTimeout(() => finish(undefined), 6000)
    audio.src = url
  })
}

/** 读取音频文件的时长（及 WAV 可直接解析的采样信息），仅用于预估输出大小。 */
export async function probeAudioMeta(file: File): Promise<AudioSourceMeta> {
  if (getAudioInputFormat(file) === 'wav') {
    try {
      const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
      const wav = parseWavFormat(head)
      if (wav) {
        const duration = wav.byteRate > 0 ? Math.max(0, file.size - 44) / wav.byteRate : undefined
        return {
          duration: duration && duration > 0 ? duration : undefined,
          sampleRate: wav.sampleRate,
          channels: wav.channels,
        }
      }
    } catch {
      // 文件头解析失败时回退到浏览器音频元数据
    }
  }

  return { duration: await probeAudioDuration(file) }
}