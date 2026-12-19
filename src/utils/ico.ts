export const ICO_MAX_SIZE = 256

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export type ParsedIco =
  | { kind: 'png'; data: Uint8Array }
  | { kind: 'rgba'; width: number; height: number; rgba: Uint8ClampedArray }

/**
 * 将一张 PNG 封装为单图 ICO（现代图标标准做法：目录 + 内嵌 PNG 数据）。
 * ICO 单边最大 256 像素，对应目录字节写 0。
 */
export function buildIcoFromPng(png: Uint8Array, width: number, height: number): Blob {
  if (width < 1 || height < 1 || width > ICO_MAX_SIZE || height > ICO_MAX_SIZE) {
    throw new Error(`ICO 图标尺寸必须在 1–${ICO_MAX_SIZE} 像素之间`)
  }

  const headerSize = 6
  const entrySize = 16
  const imageOffset = headerSize + entrySize
  const output = new Uint8Array(imageOffset + png.length)
  const view = new DataView(output.buffer)

  // ICONDIR
  view.setUint16(0, 0, true)
  view.setUint16(2, 1, true)
  view.setUint16(4, 1, true)

  // ICONDIRENTRY
  output[6] = width === ICO_MAX_SIZE ? 0 : width
  output[7] = height === ICO_MAX_SIZE ? 0 : height
  output[8] = 0
  output[9] = 0
  view.setUint16(10, 1, true)
  view.setUint16(12, 32, true)
  view.setUint32(14, png.length, true)
  view.setUint32(18, imageOffset, true)

  output.set(png, imageOffset)
  return new Blob([output], { type: 'image/x-icon' })
}

/**
 * 解析 ICO 中面积最大的一张图像：优先取内嵌 PNG；
 * 对于传统的 BMP/DIB 图标（32/24/8 位）直接解码为 RGBA，作为浏览器原生解码失败时的兜底。
 */
export function parseIco(input: ArrayBuffer): ParsedIco | null {
  if (input.byteLength < 22) return null
  const view = new DataView(input)
  const bytes = new Uint8Array(input)

  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1) return null
  const count = view.getUint16(4, true)
  if (count < 1) return null

  let best: { size: number; offset: number; bytesInRes: number } | undefined
  for (let index = 0; index < count; index += 1) {
    const entryOffset = 6 + index * 16
    if (entryOffset + 16 > bytes.length) break
    const width = bytes[entryOffset] || ICO_MAX_SIZE
    const height = bytes[entryOffset + 1] || ICO_MAX_SIZE
    const bytesInRes = view.getUint32(entryOffset + 8, true)
    const imageOffset = view.getUint32(entryOffset + 12, true)
    if (imageOffset + bytesInRes > bytes.length) continue
    const area = width * height
    if (!best || area > best.size) best = { size: area, offset: imageOffset, bytesInRes }
  }
  if (!best) return null

  const dataStart = best.offset
  const isPng = PNG_SIGNATURE.every((value, index) => bytes[dataStart + index] === value)
  if (isPng) {
    return { kind: 'png', data: bytes.slice(dataStart, dataStart + best.bytesInRes) }
  }

  // BITMAPINFOHEADER：biHeight 为实际高度的两倍（XOR 位图 + AND 掩码）。
  if (best.bytesInRes < 40) return null
  const headerSize = view.getUint32(dataStart, true)
  const width = view.getInt32(dataStart + 4, true)
  const rawHeight = view.getInt32(dataStart + 8, true)
  const height = Math.abs(rawHeight) / 2
  const bitCount = view.getUint16(dataStart + 14, true)
  const compression = view.getUint32(dataStart + 16, true)
  if (width <= 0 || height <= 0 || !Number.isInteger(height) || compression !== 0) return null
  if (![8, 24, 32].includes(bitCount)) return null

  let palette: Uint8Array | undefined
  let dataOffset = dataStart + headerSize
  if (bitCount === 8) {
    const usedColors = view.getUint32(dataStart + 32, true) || 256
    palette = bytes.subarray(dataOffset, dataOffset + usedColors * 4)
    dataOffset += usedColors * 4
  }

  const rowSize = Math.ceil((width * bitCount) / 32) * 4
  if (dataOffset + rowSize * height > dataStart + best.bytesInRes) return null

  const rgba = new Uint8ClampedArray(width * height * 4)
  let hasAlpha = false
  for (let y = 0; y < height; y += 1) {
    const sourceRow = dataOffset + (height - 1 - y) * rowSize
    for (let x = 0; x < width; x += 1) {
      const target = (y * width + x) * 4
      if (bitCount === 32) {
        const source = sourceRow + x * 4
        rgba[target] = bytes[source + 2]
        rgba[target + 1] = bytes[source + 1]
        rgba[target + 2] = bytes[source]
        rgba[target + 3] = bytes[source + 3]
        if (bytes[source + 3] !== 0) hasAlpha = true
      } else if (bitCount === 24) {
        const source = sourceRow + x * 3
        rgba[target] = bytes[source + 2]
        rgba[target + 1] = bytes[source + 1]
        rgba[target + 2] = bytes[source]
        rgba[target + 3] = 255
      } else if (palette) {
        const paletteIndex = bytes[sourceRow + x] * 4
        rgba[target] = palette[paletteIndex + 2] ?? 0
        rgba[target + 1] = palette[paletteIndex + 1] ?? 0
        rgba[target + 2] = palette[paletteIndex] ?? 0
        rgba[target + 3] = 255
      }
    }
  }

  // 部分旧图标 32 位像素的 Alpha 全为 0，此时按不透明处理。
  if (bitCount === 32 && !hasAlpha) {
    for (let index = 3; index < rgba.length; index += 4) rgba[index] = 255
  }

  return { kind: 'rgba', width, height, rgba }
}