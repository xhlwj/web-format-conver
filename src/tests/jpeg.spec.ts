import { describe, expect, it } from 'vitest'
import { stripJpegMetadata } from '../utils/jpeg'

function bytes(...values: number[]): number[] {
  return values
}

function createTestJpeg(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x01, 0x02, // APP0，保留
    0xff, 0xe1, 0x00, 0x05, 0x11, 0x12, 0x13, // EXIF，删除
    0xff, 0xe2, 0x00, 0x04, 0x21, 0x22, // ICC，保留
    0xff, 0xfe, 0x00, 0x03, 0xaa, // 注释，删除
    0xff, 0xc4, 0x00, 0x02, // 编码段，保留
    0xff, 0xda, 0x00, 0x02, 0x51, 0x52, 0xff, 0xd9, // 扫描数据原样保留
  ])
}

describe('JPEG 无损元数据清理', () => {
  it('删除 EXIF 和注释，同时保留色彩配置及压缩扫描数据', () => {
    const output = Array.from(stripJpegMetadata(createTestJpeg().buffer))
    expect(output).toEqual([
      ...bytes(0xff, 0xd8),
      ...bytes(0xff, 0xe0, 0x00, 0x04, 0x01, 0x02),
      ...bytes(0xff, 0xe2, 0x00, 0x04, 0x21, 0x22),
      ...bytes(0xff, 0xc4, 0x00, 0x02),
      ...bytes(0xff, 0xda, 0x00, 0x02, 0x51, 0x52, 0xff, 0xd9),
    ])
  })

  it('不会重新编码或改变扫描数据', () => {
    const source = createTestJpeg()
    const output = stripJpegMetadata(source.buffer)
    const scanMarker = Array.from(output).findIndex((value, index, array) =>
      value === 0xff && array[index + 1] === 0xda)
    expect(Array.from(output.slice(scanMarker))).toEqual([
      0xff, 0xda, 0x00, 0x02, 0x51, 0x52, 0xff, 0xd9,
    ])
  })

  it('拒绝非 JPEG 数据', () => {
    expect(() => stripJpegMetadata(new Uint8Array([1, 2, 3, 4]).buffer)).toThrow('不是有效的 JPEG 文件')
  })
})
