import { describe, expect, it } from 'vitest'
import {
  IMAGE_ACCEPT,
  canPreviewFormat,
  getFormatExtension,
  getFormatLabel,
  getFormatMime,
  getImageFormat,
  getOutputName,
  isSupportedImage,
} from '../utils/file'
import { encodeBmp } from '../utils/bmp'
import { buildIcoFromPng, parseIco } from '../utils/ico'
import { encodeGifFrame, isAnimatedGif } from '../utils/gif'

function makeGif(frameCount: number): ArrayBuffer {
  const bytes = [
    ...Array.from('GIF89a', (char) => char.charCodeAt(0)),
    1, 0, 1, 0, // 逻辑屏幕宽高
    0x80, 0, 0, // 全局颜色表标记 + 2 色表
    0, 0, 0, 255, 255, 255, // 调色板
  ]
  for (let index = 0; index < frameCount; index += 1) {
    bytes.push(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0)
  }
  bytes.push(0x3b)
  return new Uint8Array(bytes).buffer
}

describe('图片格式扩展', () => {
  it('识别新增的主流输入格式（按 MIME 或扩展名）', () => {
    expect(getImageFormat({ name: 'photo.avif', type: '' })).toBe('avif')
    expect(getImageFormat({ name: 'photo.HEIC', type: '' })).toBe('heic')
    expect(getImageFormat({ name: 'photo.heif', type: 'image/heif' })).toBe('heic')
    expect(getImageFormat({ name: 'anim.gif', type: 'image/gif' })).toBe('gif')
    expect(getImageFormat({ name: 'scan.bmp', type: '' })).toBe('bmp')
    expect(getImageFormat({ name: 'print.tif', type: '' })).toBe('tiff')
    expect(getImageFormat({ name: 'print.tiff', type: 'image/tiff' })).toBe('tiff')
    expect(getImageFormat({ name: 'favicon.ico', type: '' })).toBe('ico')
    expect(getImageFormat({ name: 'logo.svg', type: 'image/svg+xml' })).toBe('svg')
    expect(getImageFormat({ name: 'photo.jfif', type: '' })).toBe('jpeg')
    expect(getImageFormat({ name: 'photo.apng', type: '' })).toBe('png')
    expect(isSupportedImage({ name: 'archive.zip', type: 'application/zip' })).toBe(false)
  })

  it('accept 属性覆盖新增格式的扩展名与 MIME', () => {
    for (const token of ['.avif', '.heic', '.gif', '.bmp', '.tiff', '.ico', '.svg', 'image/avif', 'image/heif']) {
      expect(IMAGE_ACCEPT).toContain(token)
    }
  })

  it('提供格式元信息与输出扩展名', () => {
    expect(getFormatLabel('jpeg')).toBe('JPG')
    expect(getFormatExtension('jpeg')).toBe('jpg')
    expect(getFormatExtension('tiff')).toBe('tiff')
    expect(getFormatMime('avif')).toBe('image/avif')
    expect(getFormatMime('ico')).toBe('image/x-icon')
    expect(canPreviewFormat('tiff')).toBe(false)
    expect(canPreviewFormat('bmp')).toBe(true)
    expect(canPreviewFormat(undefined)).toBe(false)
  })

  it('为新增格式生成不覆盖原文件的输出名', () => {
    const convert = { operation: 'convert' as const, compressionMode: 'lossless' as const, quality: 100 }
    expect(getOutputName('photo.png', { ...convert, targetFormat: 'avif' })).toBe('photo-converted.avif')
    expect(getOutputName('photo.jpg', { ...convert, targetFormat: 'tiff' })).toBe('photo-converted.tiff')
    expect(getOutputName('photo.jpg', { ...convert, targetFormat: 'ico' })).toBe('photo-converted.ico')
    expect(getOutputName('banner.bmp', {
      operation: 'compress',
      targetFormat: 'bmp',
      compressionMode: 'lossless',
      quality: 80,
    })).toBe('banner-lossless.bmp')
    expect(getOutputName('photo.gif', {
      operation: 'compress',
      targetFormat: 'gif',
      compressionMode: 'lossy',
      quality: 60,
    })).toBe('photo-q60.gif')
  })
})

describe('BMP 编码', () => {
  it('输出标准 24 位 BMP 并处理行填充与透明像素', async () => {
    // 2×1：第一个像素为不透明红色，第二个为全透明（应合成白色）
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 0, 0, 0,
    ])
    const blob = encodeBmp(rgba, 2, 1)
    expect(blob.type).toBe('image/bmp')
    const buffer = await blob.arrayBuffer()
    const view = new DataView(buffer)
    const bytes = new Uint8Array(buffer)

    // 2 像素 × 3 字节 = 6，补齐到 4 字节边界 → 每行 8 字节
    expect(buffer.byteLength).toBe(54 + 8)
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('BM')
    expect(view.getUint32(10, true)).toBe(54)
    expect(view.getInt32(18, true)).toBe(2)
    expect(view.getInt32(22, true)).toBe(1)
    expect(view.getUint16(28, true)).toBe(24)
    // BGR 顺序：红 → 00 00 FF；透明 → 白 FF FF FF
    expect(Array.from(bytes.slice(54, 60))).toEqual([0, 0, 255, 255, 255, 255])
    expect(Array.from(bytes.slice(60, 62))).toEqual([0, 0])
  })
})

describe('ICO 构建与解析', () => {
  it('把 PNG 封装为 ICO 并可解析回相同数据', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const blob = buildIcoFromPng(png, 64, 32)
    expect(blob.type).toBe('image/x-icon')
    const buffer = await blob.arrayBuffer()
    const view = new DataView(buffer)
    expect(view.getUint16(2, true)).toBe(1)
    expect(view.getUint16(4, true)).toBe(1)
    expect(buffer.byteLength).toBe(22 + png.length)
    expect(new Uint8Array(buffer)[6]).toBe(64)
    expect(new Uint8Array(buffer)[7]).toBe(32)

    const parsed = parseIco(buffer)
    expect(parsed?.kind).toBe('png')
    if (parsed?.kind === 'png') expect(Array.from(parsed.data)).toEqual(Array.from(png))
  })

  it('256 像素在目录中写 0，超出 256 时拒绝', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    const blob = buildIcoFromPng(png, 256, 128)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(bytes[6]).toBe(0)
    expect(bytes[7]).toBe(128)
    expect(() => buildIcoFromPng(png, 300, 100)).toThrow('ICO 图标尺寸')
  })

  it('可以解析传统 32 位 BMP/DIB 图标条目', async () => {
    // 1×1 图标：ICONDIR(6) + ICONDIRENTRY(16) + BITMAPINFOHEADER(40) + 1 个 BGRA 像素
    const buffer = new ArrayBuffer(22 + 40 + 4)
    const view = new DataView(buffer)
    const bytes = new Uint8Array(buffer)
    view.setUint16(2, 1, true)
    view.setUint16(4, 1, true)
    bytes[6] = 1
    bytes[7] = 1
    view.setUint32(14, 44, true)
    view.setUint32(18, 22, true)
    view.setUint32(22, 40, true) // biSize
    view.setInt32(26, 1, true) // 宽
    view.setInt32(30, 2, true) // 高（含掩码，为实际高度的 2 倍）
    view.setUint16(34, 1, true)
    view.setUint16(36, 32, true) // 32 位
    bytes.set([10, 20, 30, 255], 62) // B G R A

    const parsed = parseIco(buffer)
    expect(parsed).toMatchObject({ kind: 'rgba', width: 1, height: 1 })
    if (parsed?.kind === 'rgba') {
      expect(Array.from(parsed.rgba)).toEqual([30, 20, 10, 255])
    }
  })
})

describe('GIF 检测与编码', () => {
  it('区分静态 GIF 与多帧动图', () => {
    expect(isAnimatedGif(makeGif(1))).toBe(false)
    expect(isAnimatedGif(makeGif(2))).toBe(true)
    expect(isAnimatedGif(new Uint8Array([1, 2, 3]).buffer)).toBe(false)
  })

  it('编码为静态 GIF', async () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4).fill(255)
    const blob = encodeGifFrame(rgba, 4, 4, 16)
    expect(blob.type).toBe('image/gif')
    expect(blob.size).toBeGreaterThan(20)
    expect(isAnimatedGif(await blob.arrayBuffer())).toBe(false)
  })
})