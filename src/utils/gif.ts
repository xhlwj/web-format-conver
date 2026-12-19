import { GIFEncoder, applyPalette, quantize } from 'gifenc'

/**
 * 判断 GIF 是否包含多帧动画。
 * 按 GIF 规范逐块读取，避免压缩数据中出现 0x2C 字节导致误判。
 */
export function isAnimatedGif(input: ArrayBuffer): boolean {
  const bytes = new Uint8Array(input)
  if (bytes.length < 14) return false
  const signature = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5])
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return false

  let offset = 13
  const packed = bytes[10]
  if (packed & 0x80) offset += 3 * 2 ** ((packed & 0x07) + 1)

  const skipSubBlocks = (): boolean => {
    while (offset < bytes.length) {
      const size = bytes[offset]
      offset += 1
      if (size === 0) return true
      offset += size
    }
    return false
  }

  let frames = 0
  while (offset < bytes.length) {
    const introducer = bytes[offset]
    offset += 1

    if (introducer === 0x3b) break

    if (introducer === 0x21) {
      offset += 1 // 扩展标签
      if (!skipSubBlocks()) break
      continue
    }

    if (introducer === 0x2c) {
      if (offset + 9 > bytes.length) break
      const imagePacked = bytes[offset + 8]
      offset += 9
      if (imagePacked & 0x80) offset += 3 * 2 ** ((imagePacked & 0x07) + 1)
      offset += 1 // LZW 最小码长
      if (!skipSubBlocks()) break
      frames += 1
      if (frames > 1) return true
      continue
    }

    break
  }
  return false
}

/**
 * 将 RGBA 像素编码为单帧 GIF。GIF 最多 256 色，调用方应先把透明区域合成到背景色。
 * maxColors 用于有损压缩时通过减少调色板颜色数来降低体积。
 */
export function encodeGifFrame(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  maxColors = 256,
): Blob {
  if (width <= 0 || height <= 0) throw new Error('无法编码空尺寸的 GIF 图片')
  const colors = Math.max(8, Math.min(256, Math.round(maxColors)))
  const palette = quantize(rgba, colors, { format: 'rgb565' })
  const indexed = applyPalette(rgba, palette, 'rgb565')
  const encoder = GIFEncoder()
  encoder.writeFrame(indexed, width, height, { palette })
  encoder.finish()
  return new Blob([encoder.bytesView()], { type: 'image/gif' })
}