import { IMAGE_ACCEPT, getFileBaseName, isSupportedImage } from './file'
import { getRawErrorMessage, hasChineseText } from './error'
import type {
  PdfAddFilesResult,
  PdfImageMargin,
  PdfImageOutputFormat,
  PdfOperation,
  PdfPageSize,
  PdfSplitMode,
} from '../types/pdf'

export interface PageRange {
  start: number
  end: number
}

export interface PdfImagePageLayout {
  pageWidth: number
  pageHeight: number
  x: number
  y: number
  width: number
  height: number
}

/** PDF 工具统一上传入口：图片与 PDF 均可直接导入，由上传逻辑自动识别并切换到对应功能 */
export const PDF_UPLOAD_ACCEPT = `${IMAGE_ACCEPT},.pdf,application/pdf,application/x-pdf`
export const PDF_LARGE_FILE_THRESHOLD = 60 * 1024 * 1024

export const A4_SIZE = { width: 595.28, height: 841.89 }
export const PDF_MAX_PAGE_SIDE = 14400

export const PDF_MARGINS: Record<PdfImageMargin, number> = {
  none: 0,
  small: 18,
  medium: 36,
  large: 54,
}

export const PDF_IMAGE_MIME: Record<PdfImageOutputFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export const PDF_IMAGE_EXTENSION: Record<PdfImageOutputFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
}

export const PDF_OPERATION_LABEL: Record<PdfOperation, string> = {
  'images-to-pdf': '图片转 PDF',
  'pdf-to-images': 'PDF 转图片',
  merge: 'PDF 合并',
  split: 'PDF 拆分',
}

const PDF_MIME_SET = new Set(['application/pdf', 'application/x-pdf'])

export function isSupportedPdf(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = (file.type || '').toLowerCase().split(';')[0].trim()
  if (PDF_MIME_SET.has(mime)) return true
  return file.name.toLowerCase().endsWith('.pdf')
}

export type PdfInputKind = 'image' | 'pdf'

/** 判断上传文件应进入图片转 PDF 还是 PDF 相关功能；不支持的格式返回 undefined */
export function getPdfInputKind(file: Pick<File, 'name' | 'type'>): PdfInputKind | undefined {
  if (isSupportedImage(file)) return 'image'
  if (isSupportedPdf(file)) return 'pdf'
  return undefined
}

export interface PdfUploadPlan<T extends Pick<File, 'name' | 'type'>> {
  images: T[]
  pdfs: T[]
  rejected: T[]
  /** 与当前任务类型不同、未被接收的文件（同一任务仅允许上传同类型文件） */
  mismatched: T[]
  /** PDF 文件归入的功能：当前已是 PDF 相关功能时沿用，否则切换到 PDF 转图片 */
  pdfOperation: PdfOperation
  /** 本次任务对应的输入类型；没有任何可识别文件且未锁定时为 undefined */
  kind?: PdfInputKind
  /** 上传后切换到的功能：有文件被接收时为本次任务对应的功能，否则为 undefined */
  operation?: PdfOperation
}

/**
 * 按文件类型拆分上传内容并决定要自动切换到的 PDF 功能。
 * lockedKind 为当前未完成任务锁定的输入类型：传入时只接收同类型文件，其他类型进入 mismatched；
 * 未锁定时（初始状态）以首个可识别文件的类型作为本次任务类型。
 */
export function planPdfUpload<T extends Pick<File, 'name' | 'type'>>(
  files: T[],
  current: PdfOperation,
  lockedKind?: PdfInputKind,
): PdfUploadPlan<T> {
  const pdfOperation: PdfOperation = current === 'images-to-pdf' ? 'pdf-to-images' : current
  const plan: PdfUploadPlan<T> = {
    images: [],
    pdfs: [],
    rejected: [],
    mismatched: [],
    pdfOperation,
    kind: lockedKind,
    operation: undefined,
  }
  let targetKind = lockedKind
  for (const file of files) {
    const kind = getPdfInputKind(file)
    if (!kind) {
      plan.rejected.push(file)
      continue
    }
    if (!targetKind) targetKind = kind
    if (kind !== targetKind) {
      plan.mismatched.push(file)
      continue
    }
    if (kind === 'image') plan.images.push(file)
    else plan.pdfs.push(file)
  }
  plan.kind = targetKind
  if (targetKind && plan.images.length + plan.pdfs.length > 0) {
    plan.operation = targetKind === 'image' ? 'images-to-pdf' : pdfOperation
  }
  return plan
}

/** 生成添加文件后的中文提示，包含自动切换功能的说明 */
export function getPdfUploadMessage(
  result: Pick<PdfAddFilesResult, 'accepted' | 'imageCount' | 'pdfCount'>,
  previousOperation: PdfOperation,
  nextOperation: PdfOperation,
): string | undefined {
  if (result.accepted <= 0) return undefined
  const parts: string[] = []
  if (result.imageCount > 0) parts.push(`${result.imageCount} 张图片`)
  if (result.pdfCount > 0) parts.push(`${result.pdfCount} 个 PDF`)
  const switched = nextOperation !== previousOperation
  return `已添加 ${parts.join('、')}${switched ? `，已切换到「${PDF_OPERATION_LABEL[nextOperation]}」` : ''}`
}

/** 生成同一任务上传了不同类型文件时的提示 */
export function getPdfMismatchMessage(kind: PdfInputKind): string {
  const target = kind === 'image' ? '图片' : ' PDF'
  return `当前任务仅支持继续添加${target}`
}

/** 计算每张图片在 PDF 页内的等比适配位置与大小（坐标原点位于页面左下角）。 */
export function computeImagePageLayout(
  imageWidth: number,
  imageHeight: number,
  pageSize: PdfPageSize,
  margin: PdfImageMargin,
): PdfImagePageLayout {
  const sourceWidth = Math.max(1, imageWidth)
  const sourceHeight = Math.max(1, imageHeight)
  let pageWidth: number
  let pageHeight: number

  if (pageSize === 'a4') {
    const landscape = sourceWidth > sourceHeight
    pageWidth = landscape ? A4_SIZE.height : A4_SIZE.width
    pageHeight = landscape ? A4_SIZE.width : A4_SIZE.height
  } else {
    const scale = Math.min(1, PDF_MAX_PAGE_SIDE / Math.max(sourceWidth, sourceHeight))
    pageWidth = sourceWidth * scale
    pageHeight = sourceHeight * scale
  }

  // 页边距不能超过页面短边的四分之一，避免“原始尺寸 + 大页边距”时内容区为负。
  const marginPt = Math.min(PDF_MARGINS[margin], Math.min(pageWidth, pageHeight) / 4)
  const availableWidth = Math.max(1, pageWidth - marginPt * 2)
  const availableHeight = Math.max(1, pageHeight - marginPt * 2)
  const fit = Math.min(availableWidth / sourceWidth, availableHeight / sourceHeight)
  const width = sourceWidth * fit
  const height = sourceHeight * fit

  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  }
}

/** 解析自定义页码范围，如 `1-3, 5, 8-10`。格式或范围不合法时抛出带中文提示的错误。 */
export function parsePageRanges(input: string, totalPages: number): PageRange[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new Error('PDF 中没有可处理的页面')
  }
  if (!input || !input.trim()) {
    throw new Error('请输入要拆分的页码范围，例如 1-3, 5')
  }

  const parts = input.split(/[,，]/).map((part) => part.trim()).filter(Boolean)
  if (parts.length === 0) {
    throw new Error('请输入要拆分的页码范围，例如 1-3, 5')
  }
  if (parts.length > 200) {
    throw new Error('拆分片段过多，请减少范围数量后重试')
  }

  const ranges: PageRange[] = []
  for (const part of parts) {
    const matched = /^(\d+)(?:\s*[-~—]\s*(\d+))?$/.exec(part)
    if (!matched) {
      throw new Error('页码范围格式有误，请使用如 1-3, 5, 8-10 的格式')
    }
    const start = Number(matched[1])
    const end = matched[2] ? Number(matched[2]) : start
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1) {
      throw new Error('页码必须是从 1 开始的整数')
    }
    if (start > end) {
      throw new Error(`页码范围起始页不能大于结束页：${start}-${end}`)
    }
    if (end > totalPages) {
      throw new Error(`页码范围超出文档总页数（共 ${totalPages} 页）`)
    }
    if (ranges.some((range) => start <= range.end && end >= range.start)) {
      throw new Error('自定义范围中存在重叠的页码，请调整后再试')
    }
    ranges.push({ start, end })
  }

  return ranges
}

/** 根据拆分模式生成每份输出包含的页码区间。 */
export function planSplitRanges(
  mode: PdfSplitMode,
  totalPages: number,
  splitEvery: number,
  splitRanges: string,
): PageRange[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new Error('PDF 中没有可处理的页面')
  }
  if (mode === 'ranges') {
    return parsePageRanges(splitRanges, totalPages)
  }
  if (mode === 'each') {
    return Array.from({ length: totalPages }, (_, index) => ({ start: index + 1, end: index + 1 }))
  }
  if (!Number.isInteger(splitEvery) || splitEvery < 1) {
    throw new Error('每份页数需为大于 0 的整数')
  }
  const ranges: PageRange[] = []
  for (let start = 1; start <= totalPages; start += splitEvery) {
    ranges.push({ start, end: Math.min(totalPages, start + splitEvery - 1) })
  }
  return ranges
}

export function formatRangeSuffix(range: PageRange): string {
  return range.start === range.end ? `p${range.start}` : `p${range.start}-${range.end}`
}

export function buildSplitFileNames(baseName: string, ranges: PageRange[]): string[] {
  const used = new Set<string>()
  return ranges.map((range, index) => {
    const suffix = formatRangeSuffix(range)
    let name = `${baseName}-${suffix}.pdf`
    if (used.has(name)) {
      let counter = index + 1
      while (used.has(`${baseName}-${suffix}-${counter}.pdf`)) counter += 1
      name = `${baseName}-${suffix}-${counter}.pdf`
    }
    used.add(name)
    return name
  })
}

export function getImagesPdfOutputName(files: Pick<File, 'name'>[]): string {
  const base = files.length > 0 ? getFileBaseName(files[0].name) : 'images'
  return files.length > 1 ? `${base}-images.pdf` : `${base}.pdf`
}

export function getMergedPdfOutputName(files: Pick<File, 'name'>[]): string {
  const base = files.length > 0 ? getFileBaseName(files[0].name) : 'document'
  return `${base}-merged.pdf`
}

export function getBatchDisplayName(operation: PdfOperation, files: Pick<File, 'name'>[]): string {
  if (files.length === 0) return operation === 'merge' ? 'PDF 合并' : '图片转 PDF'
  const first = files[0].name
  if (files.length === 1) return first
  return `${first} 等 ${files.length} ${operation === 'merge' ? '个 PDF' : '张图片'}`
}

/** 将 pdf-lib / pdf.js 及自定义错误统一成用户可读的中文提示。 */
export function getPdfErrorMessage(error: unknown, fallback = 'PDF 处理失败，请重试'): string {
  const errorName = typeof (error as { name?: unknown } | null)?.name === 'string'
    ? (error as { name: string }).name
    : ''
  const message = getRawErrorMessage(error)
  const combined = `${errorName} ${message}`

  if (/encrypt|password/i.test(combined)) {
    return 'PDF 已加密，暂不支持处理，请先解除密码保护'
  }
  if (/InvalidPDF|FormatError|InvalidPDFException|No PDF header|Failed to parse|Invalid object|Expected instance|PDF header|structure/i.test(combined)) {
    return '无法解析该 PDF，请确认文件完整且为有效的 PDF 文档'
  }
  if (message && hasChineseText(message)) return message
  return fallback
}