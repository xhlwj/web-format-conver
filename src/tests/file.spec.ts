import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  getDuplicateFilesMessage,
  getFileBaseName,
  getFileExtension,
  getImageFormat,
  getOutputName,
  getSizeChange,
  getUniqueFileName,
  isSameFile,
  isSupportedImage,
  splitDuplicateFiles,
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

describe('通用文件名工具', () => {
  it('去扩展名保留基础名，空名回退为 document', () => {
    expect(getFileBaseName('季度 报表.xlsx')).toBe('季度 报表')
    expect(getFileBaseName('.hidden')).toBe('.hidden')
    expect(getFileBaseName('notes')).toBe('notes')
    expect(getFileBaseName('   ')).toBe('document')
    expect(getFileBaseName('')).toBe('document')
  })

  it('ZIP 内重名文件追加序号并保留扩展名', () => {
    const used = new Set<string>()
    expect(getUniqueFileName('a.png', used)).toBe('a.png')
    expect(getUniqueFileName('a.png', used)).toBe('a (2).png')
    expect(getUniqueFileName('a.png', used)).toBe('a (3).png')
    expect(getUniqueFileName('readme', used)).toBe('readme')
    expect(getUniqueFileName('readme', used)).toBe('readme (2)')
    expect(used.has('a (3).png')).toBe(true)
  })
})

describe('文件大小展示', () => {
  it('格式化常见文件大小', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
  })

  it('判断同一文件并筛除重复上传', () => {
    expect(isSameFile({ name: 'a.pdf', size: 100, lastModified: 1 }, { name: 'a.pdf', size: 100, lastModified: 1 })).toBe(true)
    expect(isSameFile({ name: 'a.pdf', size: 100, lastModified: 1 }, { name: 'a.pdf', size: 100, lastModified: 2 })).toBe(false)
    expect(isSameFile({ name: 'a.pdf', size: 100 }, { name: 'a.pdf', size: 100 })).toBe(true)
    expect(isSameFile({ name: 'a.pdf', size: 100 }, { name: 'b.pdf', size: 100 })).toBe(false)
    expect(isSameFile({ name: 'a.pdf', size: 100 }, { name: 'a.pdf', size: 200 })).toBe(false)

    const existing = [{ name: 'exists.png', size: 10, lastModified: 5 }]
    const incoming = [
      { name: 'exists.png', size: 10, lastModified: 5 },
      { name: 'new.png', size: 20, lastModified: 6 },
      { name: 'new.png', size: 20, lastModified: 6 },
      { name: 'exists.png', size: 10, lastModified: 9 },
    ]
    const { fresh, duplicates } = splitDuplicateFiles(incoming, existing)
    expect(fresh.map((file) => `${file.name}:${file.lastModified}`)).toEqual(['new.png:6', 'exists.png:9'])
    expect(duplicates).toHaveLength(2)

    expect(getDuplicateFilesMessage(['a.png'])).toBe('文件已存在：a.png')
    expect(getDuplicateFilesMessage(['a.png', 'b.png', 'c.png'])).toBe('文件已存在：a.png、b.png 等 3 个文件')
  })

  it('计算缩小或增大的百分比', () => {
    expect(getSizeChange(1000, 750)).toBe(25)
    expect(getSizeChange(1000, 1250)).toBe(-25)
    expect(getSizeChange(0, 100)).toBe(0)
  })
})
