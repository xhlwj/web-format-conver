/**
 * 删除 JPEG 中常见元数据段，不重编码图像扫描数据。
 * 保留 ICC 色彩配置（APP2）与 Adobe 色彩标记（APP14）。
 */
export function stripJpegMetadata(input: ArrayBuffer): Uint8Array {
  const source = new Uint8Array(input)
  if (source.length < 4 || source[0] !== 0xff || source[1] !== 0xd8) {
    throw new Error('不是有效的 JPEG 文件')
  }

  const chunks: Uint8Array[] = [source.slice(0, 2)]
  let offset = 2

  while (offset < source.length) {
    if (source[offset] !== 0xff) {
      throw new Error('JPEG 文件结构损坏')
    }

    const markerStart = offset
    while (offset < source.length && source[offset] === 0xff) offset += 1
    if (offset >= source.length) break

    const marker = source[offset]
    offset += 1

    // 文件结束或扫描数据开始：其后的压缩数据必须原样保留。
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(source.slice(markerStart))
      break
    }

    // 无负载标记。
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(source.slice(markerStart, offset))
      continue
    }

    if (offset + 2 > source.length) throw new Error('JPEG 文件结构损坏')
    const segmentLength = (source[offset] << 8) | source[offset + 1]
    if (segmentLength < 2 || offset + segmentLength > source.length) {
      throw new Error('JPEG 文件结构损坏')
    }

    const segmentEnd = offset + segmentLength
    const isExifOrXmp = marker === 0xe1
    const isIptc = marker === 0xed
    const isComment = marker === 0xfe

    if (!isExifOrXmp && !isIptc && !isComment) {
      chunks.push(source.slice(markerStart, segmentEnd))
    }
    offset = segmentEnd
  }

  const output = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
  let writeOffset = 0
  for (const chunk of chunks) {
    output.set(chunk, writeOffset)
    writeOffset += chunk.length
  }
  return output
}
