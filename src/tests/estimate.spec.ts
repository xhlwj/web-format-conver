import { describe, expect, it } from 'vitest'
import { parseWavFormat } from '../utils/audioMeta'
import {
  estimateAudioOutputSize,
  estimateImageOutputSize,
  estimateImagesToPdfSize,
  estimateOfficeOutputSize,
  estimatePdfOutputSize,
} from '../utils/estimate'
import type { ImageConversionOptions } from '../types/converter'

function makeImage(name: string, size: number, type = ''): Pick<File, 'name' | 'size' | 'type'> {
  return { name, size, type }
}

const CONVERT_OPTIONS: ImageConversionOptions = {
  operation: 'convert',
  targetFormat: 'webp',
  compressionMode: 'lossless',
  quality: 100,
}

function makeWavHeader(sampleRate = 44100, channels = 2, bitsPerSample = 16): Uint8Array {
  const byteRate = sampleRate * channels * (bitsPerSample / 8)
  const buffer = new ArrayBuffer(44)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  const writeAscii = (offset: number, text: string): void => {
    for (let index = 0; index < text.length; index += 1) bytes[offset + index] = text.charCodeAt(index)
  }
  writeAscii(0, 'RIFF')
  view.setUint32(4, 36, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, channels * (bitsPerSample / 8), true)
  view.setUint16(34, bitsPerSample, true)
  writeAscii(36, 'data')
  view.setUint32(40, 0, true)
  return bytes
}

describe('图片输出大小预估', () => {
  it('常见转换方向给出合理量级：WebP 更小、BMP/PNG 更大', () => {
    const photo = makeImage('photo.jpg', 2 * 1024 * 1024, 'image/jpeg')
    const webp = estimateImageOutputSize(photo, CONVERT_OPTIONS)
    const avif = estimateImageOutputSize(photo, { ...CONVERT_OPTIONS, targetFormat: 'avif' })
    const png = estimateImageOutputSize(photo, { ...CONVERT_OPTIONS, targetFormat: 'png' })
    const bmp = estimateImageOutputSize(photo, { ...CONVERT_OPTIONS, targetFormat: 'bmp' })

    expect(webp).toBeDefined()
    expect(avif).toBeDefined()
    expect(png).toBeDefined()
    expect(bmp).toBeDefined()
    expect(webp!).toBeLessThan(photo.size)
    expect(avif!).toBeLessThan(webp!)
    expect(png!).toBeGreaterThan(photo.size)
    expect(bmp!).toBeGreaterThan(png!)
  })

  it('有损压缩时质量越低预估越小，无损压缩保持接近原体积', () => {
    const photo = makeImage('photo.jpg', 1024 * 1024, 'image/jpeg')
    const base = { operation: 'compress' as const, targetFormat: 'jpeg' as const, compressionMode: 'lossy' as const }
    const high = estimateImageOutputSize(photo, { ...base, quality: 90 })
    const low = estimateImageOutputSize(photo, { ...base, quality: 30 })
    expect(high).toBeDefined()
    expect(low).toBeDefined()
    expect(low!).toBeLessThan(high!)

    const lossless = estimateImageOutputSize(photo, {
      operation: 'compress',
      targetFormat: 'jpeg',
      compressionMode: 'lossless',
      quality: 80,
    })
    expect(lossless!).toBeGreaterThan(0)
    expect(lossless!).toBeLessThan(photo.size)
  })

  it('ICO 预估受 256×256 上限约束', () => {
    const bigPng = makeImage('hero.png', 20 * 1024 * 1024, 'image/png')
    const ico = estimateImageOutputSize(bigPng, { ...CONVERT_OPTIONS, targetFormat: 'ico' })
    expect(ico).toBeDefined()
    // 缩放后不超过 256×256 的 PNG 体积量级
    expect(ico!).toBeLessThan(80 * 1024)
  })

  it('SVG 输入、空文件或非法目标格式不给出预估', () => {
    expect(estimateImageOutputSize(makeImage('logo.svg', 4096, 'image/svg+xml'), CONVERT_OPTIONS)).toBeUndefined()
    expect(estimateImageOutputSize(makeImage('photo.jpg', 0, 'image/jpeg'), CONVERT_OPTIONS)).toBeUndefined()
    expect(estimateImageOutputSize(makeImage('photo.jpg', 1024, 'image/jpeg'), { ...CONVERT_OPTIONS, targetFormat: 'heic' })).toBeUndefined()
  })
})

describe('PDF 输出大小预估', () => {
  it('PDF 合并且输出体积与原文件总大小接近', () => {
    const size = 5 * 1024 * 1024
    const estimate = estimatePdfOutputSize({
      operation: 'merge',
      files: [makeImage('a.pdf', size, 'application/pdf')],
      size,
    })
    expect(estimate).toBe(Math.round(size * 0.97))
  })

  it('图片转 PDF 按嵌入 JPEG 量级累加，SVG 不估算', () => {
    const png = makeImage('a.png', 1024 * 1024, 'image/png')
    const jpg = makeImage('b.jpg', 1024 * 1024, 'image/jpeg')
    const estimate = estimateImagesToPdfSize([png, jpg])
    expect(estimate).toBeDefined()
    expect(estimate!).toBeGreaterThan(0)
    expect(estimateImagesToPdfSize([makeImage('logo.svg', 2048, 'image/svg+xml')])).toBeUndefined()
  })

  it('PDF 转图片与拆分缺少页数前置信息，不估算', () => {
    const pdf = makeImage('doc.pdf', 1024 * 1024, 'application/pdf')
    expect(estimatePdfOutputSize({ operation: 'pdf-to-images', files: [pdf], size: pdf.size })).toBeUndefined()
    expect(estimatePdfOutputSize({ operation: 'split', files: [pdf], size: pdf.size })).toBeUndefined()
  })
})

describe('办公文档输出大小预估', () => {
  it('表格互转按输入 / 目标格式给出经验比例', () => {
    const xlsx = makeImage('sheet.xlsx', 1024 * 1024, '')
    expect(estimateOfficeOutputSize(xlsx, { operation: 'table', tableFormat: 'csv', docxFormat: 'html' }))
      .toBe(Math.round(xlsx.size * 2.4))
    expect(estimateOfficeOutputSize(xlsx, { operation: 'table', tableFormat: 'json', docxFormat: 'html' }))
      .toBe(Math.round(xlsx.size * 4.2))

    const csv = makeImage('sheet.csv', 1024 * 1024, 'text/csv')
    expect(estimateOfficeOutputSize(csv, { operation: 'table', tableFormat: 'xlsx', docxFormat: 'html' }))
      .toBe(Math.round(csv.size * 0.55))
    expect(estimateOfficeOutputSize(csv, { operation: 'table', tableFormat: 'csv', docxFormat: 'html' })).toBeUndefined()
  })

  it('Word 转文本按容器与目标格式给出经验比例', () => {
    const docx = makeImage('report.docx', 1024 * 1024, '')
    const txt = estimateOfficeOutputSize(docx, { operation: 'docx', tableFormat: 'xlsx', docxFormat: 'txt' })
    const html = estimateOfficeOutputSize(docx, { operation: 'docx', tableFormat: 'xlsx', docxFormat: 'html' })
    expect(txt).toBe(Math.round(docx.size * 0.2))
    expect(html).toBe(Math.round(docx.size * 0.3))
    expect(html!).toBeGreaterThan(txt!)

    const legacyDoc = makeImage('old.doc', 1024 * 1024, 'application/msword')
    expect(estimateOfficeOutputSize(legacyDoc, { operation: 'docx', tableFormat: 'xlsx', docxFormat: 'markdown' }))
      .toBe(Math.round(legacyDoc.size * 0.09))
  })
})

describe('音频输出大小预估', () => {
  it('按时长与目标码率估算 MP3 / AAC / OGG', () => {
    const duration = 60
    const mp3High = estimateAudioOutputSize({ size: 2 * 1024 * 1024, name: 'song.mp3', duration }, { format: 'mp3', quality: 'high' })
    const mp3Standard = estimateAudioOutputSize({ size: 2 * 1024 * 1024, name: 'song.mp3', duration }, { format: 'mp3', quality: 'standard' })
    expect(mp3High).toBe(Math.round((duration * 192 * 1000 / 8) * 1.01 + 1024))
    expect(mp3Standard!).toBeLessThan(mp3High!)

    const aac = estimateAudioOutputSize({ size: 2 * 1024 * 1024, name: 'song.m4a', duration }, { format: 'aac', quality: 'high' })
    expect(aac!).toBeGreaterThan(mp3High!)

    const ogg = estimateAudioOutputSize({ size: 2 * 1024 * 1024, name: 'song.flac', duration }, { format: 'ogg', quality: 'high' })
    expect(ogg).toBe(Math.round((duration * 192 * 1000 / 8) * 1.02 + 1024))
  })

  it('WAV 输出按 PCM 16-bit 计算，优先使用探测到的采样率与声道', () => {
    const stereo = estimateAudioOutputSize({ size: 5 * 1024 * 1024, name: 'song.wav', duration: 10, sampleRate: 44100, channels: 2 }, { format: 'wav', quality: 'high' })
    expect(stereo).toBe(Math.round(10 * 44100 * 2 * 2 + 44))
    const mono48k = estimateAudioOutputSize({ size: 5 * 1024 * 1024, name: 'voice.wav', duration: 10, sampleRate: 48000, channels: 1 }, { format: 'wav', quality: 'high' })
    expect(mono48k).toBe(Math.round(10 * 48000 * 1 * 2 + 44))
  })

  it('时长未知时按输入格式常见码率反推，无法识别格式则不估算', () => {
    const mp3 = estimateAudioOutputSize({ size: 1024 * 1024, name: 'song.mp3' }, { format: 'mp3', quality: 'high' })
    expect(mp3).toBeDefined()
    expect(mp3!).toBeGreaterThan(1024)
    expect(estimateAudioOutputSize({ size: 1024 * 1024, name: 'mystery.bin' }, { format: 'mp3', quality: 'high' })).toBeUndefined()
    expect(estimateAudioOutputSize({ size: 0, name: 'song.mp3', duration: 10 }, { format: 'mp3', quality: 'high' })).toBeUndefined()
  })
})

describe('WAV 文件头解析', () => {
  it('读取采样率、声道数与字节率', () => {
    const info = parseWavFormat(makeWavHeader(48000, 2, 16))
    expect(info).toEqual({ sampleRate: 48000, channels: 2, bitsPerSample: 16, byteRate: 48000 * 2 * 2 })
  })

  it('非 WAV 或过短数据返回 undefined', () => {
    expect(parseWavFormat(new Uint8Array([1, 2, 3]))).toBeUndefined()
    const notWav = makeWavHeader(44100, 2, 16)
    notWav[0] = 0
    expect(parseWavFormat(notWav)).toBeUndefined()
  })
})