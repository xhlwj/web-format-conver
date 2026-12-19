import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  getFileExtension,
  getImageFormat,
  getOutputName,
  getSizeChange,
  isSupportedImage,
} from '../utils/file'

const defaultOptions = {
  operation: 'convert' as const,
  targetFormat: 'webp' as const,
  compressionMode: 'lossless' as const,
  quality: 100,
}

describe('文件识别与命名', () => {
  it('按 MIME 或扩展名识别支持的图片', () => {
    expect(isSupportedImage({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(true)
    expect(isSupportedImage({ name: 'photo.PNG', type: '' })).toBe(true)
    expect(isSupportedImage({ name: 'photo.webp', type: '' })).toBe(true)
    expect(isSupportedImage({ name: 'document.pdf', type: 'application/pdf' })).toBe(false)
    expect(getImageFormat({ name: 'photo.jpeg', type: '' })).toBe('jpeg')
  })

  it('读取扩展名并生成不覆盖原文件的输出名', () => {
    expect(getFileExtension('archive.photo.JPG')).toBe('jpg')
    expect(getFileExtension('README')).toBe('')
    expect(getOutputName('my.photo.png', defaultOptions)).toBe('my.photo-converted.webp')
    expect(getOutputName('photo.jpg', {
      operation: 'compress',
      targetFormat: 'jpeg',
      compressionMode: 'lossless',
      quality: 100,
    })).toBe('photo-lossless.jpg')
    expect(getOutputName('photo.png', {
      operation: 'compress',
      targetFormat: 'png',
      compressionMode: 'lossy',
      quality: 72,
    })).toBe('photo-q72.png')
  })
})

describe('文件大小展示', () => {
  it('格式化常见文件大小', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
  })

  it('计算缩小或增大的百分比', () => {
    expect(getSizeChange(1000, 750)).toBe(25)
    expect(getSizeChange(1000, 1250)).toBe(-25)
    expect(getSizeChange(0, 100)).toBe(0)
  })
})
