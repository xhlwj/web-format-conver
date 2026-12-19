import { describe, expect, it } from 'vitest'
import {
  A4_SIZE,
  buildSplitFileNames,
  computeImagePageLayout,
  getBatchDisplayName,
  getImagesPdfOutputName,
  getMergedPdfOutputName,
  getPdfErrorMessage,
  isSupportedPdf,
  parsePageRanges,
  planSplitRanges,
} from '../utils/pdf'

describe('PDF 格式识别', () => {
  it('按扩展名或 MIME 识别 PDF', () => {
    expect(isSupportedPdf({ name: 'report.pdf', type: '' })).toBe(true)
    expect(isSupportedPdf({ name: 'REPORT.PDF', type: 'application/octet-stream' })).toBe(true)
    expect(isSupportedPdf({ name: 'noext', type: 'application/pdf' })).toBe(true)
    expect(isSupportedPdf({ name: 'photo.png', type: 'image/png' })).toBe(false)
  })
})

describe('图片转 PDF 页面布局', () => {
  it('A4 根据图片方向自动选择横版或竖版，并保持比例居中', () => {
    const landscape = computeImagePageLayout(800, 600, 'a4', 'small')
    expect(landscape.pageWidth).toBeCloseTo(A4_SIZE.height)
    expect(landscape.pageHeight).toBeCloseTo(A4_SIZE.width)
    expect(landscape.width).toBeLessThanOrEqual(landscape.pageWidth - 36 + 0.001)
    expect(landscape.height).toBeLessThanOrEqual(landscape.pageHeight - 36 + 0.001)
    expect(landscape.width / landscape.height).toBeCloseTo(800 / 600, 5)
    expect(landscape.x).toBeGreaterThanOrEqual(0)
    expect(landscape.y).toBeGreaterThanOrEqual(0)

    const portrait = computeImagePageLayout(600, 800, 'a4', 'small')
    expect(portrait.pageWidth).toBeCloseTo(A4_SIZE.width)
    expect(portrait.pageHeight).toBeCloseTo(A4_SIZE.height)
    expect(portrait.width / portrait.height).toBeCloseTo(600 / 800, 5)
  })

  it('原始尺寸模式保持图片比例并限制在 PDF 最大页面尺寸内', () => {
    const normal = computeImagePageLayout(1200, 800, 'original', 'none')
    expect(normal).toMatchObject({ pageWidth: 1200, pageHeight: 800, x: 0, y: 0, width: 1200, height: 800 })

    const huge = computeImagePageLayout(20000, 10000, 'original', 'none')
    expect(huge.pageWidth).toBe(14400)
    expect(huge.pageHeight).toBe(7200)
    expect(huge.width).toBe(14400)
  })

  it('原始尺寸配大页边距时会限制边距，内容区不会变成负数', () => {
    const layout = computeImagePageLayout(100, 100, 'original', 'large')
    expect(layout.pageWidth).toBe(100)
    expect(layout.x).toBeCloseTo(25)
    expect(layout.width).toBeCloseTo(50)
    expect(layout.height).toBeCloseTo(50)
  })
})

describe('PDF 拆分页码范围', () => {
  it('解析单个页码、区间与中英文逗号', () => {
    expect(parsePageRanges('1-3, 5, 8-10', 10)).toEqual([
      { start: 1, end: 3 },
      { start: 5, end: 5 },
      { start: 8, end: 10 },
    ])
    expect(parsePageRanges(' 2 ，4~6 ', 6)).toEqual([
      { start: 2, end: 2 },
      { start: 4, end: 6 },
    ])
  })

  it('无效输入会给出明确中文错误', () => {
    expect(() => parsePageRanges('', 5)).toThrow('请输入要拆分的页码范围')
    expect(() => parsePageRanges('abc', 5)).toThrow('页码范围格式有误')
    expect(() => parsePageRanges('0-2', 5)).toThrow('页码必须是从 1 开始的整数')
    expect(() => parsePageRanges('3-1', 5)).toThrow('起始页不能大于结束页')
    expect(() => parsePageRanges('1-6', 5)).toThrow('超出文档总页数（共 5 页）')
    expect(() => parsePageRanges('1-3, 3-5', 5)).toThrow('存在重叠的页码')
  })

  it('按拆分模式生成区间：逐页、每 N 页、自定义', () => {
    expect(planSplitRanges('each', 3, 2, '')).toEqual([
      { start: 1, end: 1 },
      { start: 2, end: 2 },
      { start: 3, end: 3 },
    ])
    expect(planSplitRanges('every', 5, 2, '')).toEqual([
      { start: 1, end: 2 },
      { start: 3, end: 4 },
      { start: 5, end: 5 },
    ])
    expect(planSplitRanges('every', 4, 10, '')).toEqual([{ start: 1, end: 4 }])
    expect(planSplitRanges('ranges', 10, 2, '1-2, 8-10')).toEqual([
      { start: 1, end: 2 },
      { start: 8, end: 10 },
    ])
    expect(() => planSplitRanges('every', 5, 0, '')).toThrow('每份页数需为大于 0 的整数')
  })

  it('生成唯一且可读的拆分文件名', () => {
    expect(buildSplitFileNames('report', [{ start: 1, end: 3 }, { start: 4, end: 4 }])).toEqual([
      'report-p1-3.pdf',
      'report-p4.pdf',
    ])
    expect(buildSplitFileNames('report', [{ start: 1, end: 2 }, { start: 1, end: 2 }])[1]).not.toBe('report-p1-2.pdf')
  })
})

describe('PDF 输出命名与错误提示', () => {
  it('生成图片转 PDF、合并 PDF 与批次展示名称', () => {
    expect(getImagesPdfOutputName([{ name: 'photo.jpg' }])).toBe('photo.pdf')
    expect(getImagesPdfOutputName([{ name: 'photo.jpg' }, { name: 'b.png' }])).toBe('photo-images.pdf')
    expect(getMergedPdfOutputName([{ name: 'a.pdf' }, { name: 'b.pdf' }])).toBe('a-merged.pdf')
    expect(getBatchDisplayName('merge', [{ name: 'a.pdf' }, { name: 'b.pdf' }])).toBe('a.pdf 等 2 个 PDF')
    expect(getBatchDisplayName('images-to-pdf', [{ name: 'a.png' }])).toBe('a.png')
  })

  it('把加密、损坏与自定义错误转换成中文提示', () => {
    const encrypted = Object.assign(new Error('Input document is encrypted'), { name: 'EncryptedPDFError' })
    expect(getPdfErrorMessage(encrypted)).toContain('PDF 已加密')
    const password = Object.assign(new Error('No password given'), { name: 'PasswordException' })
    expect(getPdfErrorMessage(password)).toContain('PDF 已加密')
    const invalid = Object.assign(new Error('Invalid PDF structure'), { name: 'InvalidPDFException' })
    expect(getPdfErrorMessage(invalid)).toContain('无法解析该 PDF')
    expect(getPdfErrorMessage(new Error('第 2 张图片无法嵌入 PDF'))).toBe('第 2 张图片无法嵌入 PDF')
    expect(getPdfErrorMessage(new Error('undefined boom'), '自定义兜底')).toBe('自定义兜底')
  })
})