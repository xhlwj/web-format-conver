/**
 * 将 RGBA 像素编码为 24 位 BMP（未压缩、自下而上存储）。
 * 透明像素会合成到白色背景，因为 24 位 BMP 不包含透明通道。
 */
export function encodeBmp(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Blob {
  if (width <= 0 || height <= 0) throw new Error('无法编码空尺寸的 BMP 图片')

  const rowSize = Math.ceil((width * 3) / 4) * 4
  const pixelSize = rowSize * height
  const fileSize = 54 + pixelSize
  const buffer = new ArrayBuffer(fileSize)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  // BITMAPFILEHEADER
  bytes[0] = 0x42 // B
  bytes[1] = 0x4d // M
  view.setUint32(2, fileSize, true)
  view.setUint32(6, 0, true)
  view.setUint32(10, 54, true)

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(30, 0, true)
  view.setUint32(34, pixelSize, true)
  view.setInt32(38, 2835, true)
  view.setInt32(42, 2835, true)
  view.setUint32(46, 0, true)
  view.setUint32(50, 0, true)

  let offset = 54
  for (let y = height - 1; y >= 0; y -= 1) {
    let pixel = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[pixel + 3] / 255
      const r = Math.round(rgba[pixel] * alpha + 255 * (1 - alpha))
      const g = Math.round(rgba[pixel + 1] * alpha + 255 * (1 - alpha))
      const b = Math.round(rgba[pixel + 2] * alpha + 255 * (1 - alpha))
      bytes[offset] = b
      bytes[offset + 1] = g
      bytes[offset + 2] = r
      offset += 3
      pixel += 4
    }
    // 每行补齐到 4 字节边界（ArrayBuffer 初始为 0，无需显式写入）
    offset += rowSize - width * 3
  }

  return new Blob([buffer], { type: 'image/bmp' })
}