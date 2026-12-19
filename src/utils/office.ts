import { getFileBaseName, getFileExtension } from './file'
import { getRawErrorMessage, hasChineseText } from './error'
import type {
  OfficeAddFilesResult,
  OfficeDocxFormat,
  OfficeOperation,
  OfficeTableFormat,
  OfficeTableSourceFormat,
  OfficeWordSourceFormat,
} from '../types/office'

export const OFFICE_LARGE_FILE_THRESHOLD = 60 * 1024 * 1024

/** 办公文档统一上传入口：表格与 Word 文档均可直接导入，由上传逻辑自动识别并切换到对应功能 */
export const OFFICE_UPLOAD_ACCEPT = [
  '.xlsx',
  '.xls',
  '.csv',
  '.json',
  '.docx',
  '.doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/json',
  'text/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
].join(',')

export const TABLE_FORMAT_LABELS: Record<OfficeTableSourceFormat, string> = {
  xlsx: 'XLSX',
  xls: 'XLS',
  csv: 'CSV',
  json: 'JSON',
}

export const OFFICE_OPERATION_LABELS: Record<OfficeOperation, string> = {
  table: '表格互转',
  docx: 'Word 转文本',
}

/** 上传区展示的格式标签，覆盖表格与 Word 的全部受支持输入。 */
export const OFFICE_INPUT_FORMATS: string[] = ['XLSX', 'XLS', 'CSV', 'JSON', 'DOCX', 'DOC']

export const OFFICE_TABLE_TARGET_META: Record<
  OfficeTableFormat,
  { label: string; mime: string; icon: string }
> = {
  xlsx: {
    label: 'XLSX',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    icon: 'lucide:sheet',
  },
  csv: { label: 'CSV', mime: 'text/csv;charset=utf-8', icon: 'lucide:sheet' },
  json: { label: 'JSON', mime: 'application/json;charset=utf-8', icon: 'lucide:file-text' },
}

export const OFFICE_DOCX_TARGET_META: Record<
  OfficeDocxFormat,
  { label: string; mime: string; icon: string; extension: string }
> = {
  html: {
    label: 'HTML',
    mime: 'text/html;charset=utf-8',
    icon: 'lucide:file-text',
    extension: 'html',
  },
  txt: {
    label: 'TXT',
    mime: 'text/plain;charset=utf-8',
    icon: 'lucide:file-text',
    extension: 'txt',
  },
  markdown: {
    label: 'Markdown',
    mime: 'text/markdown;charset=utf-8',
    icon: 'lucide:file-text',
    extension: 'md',
  },
}

const EXTENSION_FORMAT: Record<string, OfficeTableSourceFormat> = {
  xlsx: 'xlsx',
  xls: 'xls',
  csv: 'csv',
  json: 'json',
}

const MIME_FORMAT: Record<string, OfficeTableSourceFormat> = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'text/csv': 'csv',
  'application/csv': 'csv',
  'application/json': 'json',
  'text/json': 'json',
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const DOC_MIME = 'application/msword'

/** 复用通用的文件名去扩展名函数，保持导出文件命名规则一致。 */
export function getOfficeOutputName(fileName: string, extension: string): string {
  return `${getFileBaseName(fileName)}.${extension}`
}

export function getTableSourceFormat(
  file: Pick<File, 'name' | 'type'>,
): OfficeTableSourceFormat | undefined {
  const extension = getFileExtension(file.name)
  if (extension in EXTENSION_FORMAT) return EXTENSION_FORMAT[extension]
  const mime = (file.type || '').toLowerCase().split(';')[0].trim()
  return MIME_FORMAT[mime]
}

export function isSupportedTableFile(file: Pick<File, 'name' | 'type'>): boolean {
  return Boolean(getTableSourceFormat(file))
}

export function isLegacyDocFile(file: Pick<File, 'name'>): boolean {
  return getFileExtension(file.name) === 'doc'
}

/** 识别 Word 文档版本：旧版二进制 DOC 或 OOXML DOCX。 */
export function getWordSourceFormat(
  file: Pick<File, 'name' | 'type'>,
): OfficeWordSourceFormat | undefined {
  const extension = getFileExtension(file.name)
  if (extension === 'docx') return 'docx'
  if (extension === 'doc') return 'doc'
  const mime = (file.type || '').toLowerCase().split(';')[0].trim()
  if (mime === DOCX_MIME) return 'docx'
  if (mime === DOC_MIME) return 'doc'
  return undefined
}

export function isSupportedDocxFile(file: Pick<File, 'name' | 'type'>): boolean {
  return Boolean(getWordSourceFormat(file))
}

/** 判断上传文件归属的办公文档功能；不支持的格式返回 undefined */
export function getOfficeInputKind(file: Pick<File, 'name' | 'type'>): OfficeOperation | undefined {
  if (isSupportedTableFile(file)) return 'table'
  if (isSupportedDocxFile(file)) return 'docx'
  return undefined
}

export interface OfficeUploadPlan<T extends Pick<File, 'name' | 'type'>> {
  table: T[]
  docx: T[]
  rejected: T[]
  /** 与当前任务类型不同、未被接收的文件（同一任务仅允许上传同类型文件） */
  mismatched: T[]
  /** 本次任务锁定的办公文档功能：有文件被接收或已锁定时为对应功能，否则为 undefined */
  operation?: OfficeOperation
}

/**
 * 按文件类型拆分上传内容并决定要自动切换到的办公文档功能。
 * lockedOperation 为当前未完成任务锁定的功能：传入时只接收同类型文件，其他类型进入 mismatched；
 * 未锁定时（初始状态）以首个可识别文件的类型作为本次任务类型。
 */
export function planOfficeUpload<T extends Pick<File, 'name' | 'type'>>(
  files: T[],
  lockedOperation?: OfficeOperation,
): OfficeUploadPlan<T> {
  const plan: OfficeUploadPlan<T> = {
    table: [],
    docx: [],
    rejected: [],
    mismatched: [],
    operation: lockedOperation,
  }
  let target = lockedOperation
  for (const file of files) {
    const kind = getOfficeInputKind(file)
    if (!kind) {
      plan.rejected.push(file)
      continue
    }
    if (!target) target = kind
    if (kind !== target) {
      plan.mismatched.push(file)
      continue
    }
    plan[kind].push(file)
  }
  plan.operation = plan.table.length + plan.docx.length > 0 ? target : undefined
  return plan
}

/** 生成添加文件后的中文提示，包含自动切换功能的说明 */
export function getOfficeUploadMessage(
  result: Pick<OfficeAddFilesResult, 'accepted' | 'tableCount' | 'docxCount'>,
  previousOperation: OfficeOperation,
  nextOperation: OfficeOperation,
): string | undefined {
  if (result.accepted <= 0) return undefined
  const parts: string[] = []
  if (result.tableCount > 0) parts.push(`${result.tableCount} 个表格文件`)
  if (result.docxCount > 0) parts.push(`${result.docxCount} 个 Word 文档`)
  const switched = nextOperation !== previousOperation
  return `已添加 ${parts.join('、')}${switched ? `，已切换到「${OFFICE_OPERATION_LABELS[nextOperation]}」` : ''}`
}

/** 生成同一任务上传了不同类型文件时的提示 */
export function getOfficeMismatchMessage(operation: OfficeOperation): string {
  const target = operation === 'table' ? '表格文件' : ' Word 文档'
  return `当前任务仅支持继续添加${target}`
}

export function getSameFormatMessage(source: OfficeTableSourceFormat): string {
  return `输入文件已经是 ${TABLE_FORMAT_LABELS[source]} 格式，请切换目标格式后再转换`
}

export function getOfficeErrorMessage(
  error: unknown,
  fallback: string,
  context?: OfficeOperation,
): string {
  const message = getRawErrorMessage(error)
  if (!message) return fallback
  if (hasChineseText(message)) return message
  if (/password|encrypted|encryption/i.test(message)) {
    return '文件已加密，暂不支持转换，请解除密码后再试'
  }
  if (context === 'docx') {
    return '无法解析该 Word 文档，请确认文件完整、未加密，且格式为 DOCX 或 Word 97-2003 DOC'
  }
  if (context === 'table') {
    return '无法解析该表格文件，请确认文件完整且格式正确'
  }
  return fallback
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPE_MAP[character])
}

/** 将 Mammoth 输出的正文片段包装为可独立打开的完整 HTML 文档（复用基础排版样式）。 */
export function buildDocxHtmlDocument(title: string, bodyHtml: string): string {
  const safeTitle = escapeHtml(title)
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; }
  body {
    max-width: 860px;
    margin: 0 auto;
    padding: 48px 28px 64px;
    color: #1f2937;
    background: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    font-size: 16px;
    line-height: 1.75;
    word-break: break-word;
  }
  h1, h2, h3, h4, h5, h6 { color: #111827; line-height: 1.35; margin: 1.4em 0 0.6em; }
  h1 { font-size: 1.9em; }
  h2 { font-size: 1.5em; }
  h3 { font-size: 1.25em; }
  p { margin: 0.7em 0; }
  ul, ol { padding-left: 1.6em; }
  a { color: #0f8a6c; }
  img { max-width: 100%; height: auto; }
  table { width: 100%; margin: 1em 0; border-collapse: collapse; }
  th, td { padding: 8px 12px; border: 1px solid #d1d5db; text-align: left; vertical-align: top; }
  th { background: #f3f4f6; }
  blockquote { margin: 1em 0; padding: 4px 16px; color: #4b5563; border-left: 4px solid #24b891; }
  pre { overflow-x: auto; padding: 12px 14px; border-radius: 8px; background: #f3f4f6; }
  @media (max-width: 640px) {
    body { padding: 28px 16px 40px; font-size: 15px; }
  }
  @media print {
    body { max-width: none; padding: 0; }
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>
`
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && !(value instanceof Date)
  )
}

export function isBlankCell(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

/** 将 JSON 数据规范化为可供表格库写入的二维行数据（首行可作为表头）。 */
export function buildRowsFromJson(parsed: unknown): { rows: unknown[][]; dataRowCount: number } {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) throw new Error('JSON 中没有可转换的数据')
    const firstContent = parsed.find((item) => item !== null && item !== undefined)

    if (isPlainObject(firstContent)) {
      const keys: string[] = []
      const seen = new Set<string>()
      for (const item of parsed) {
        if (!isPlainObject(item)) continue
        for (const key of Object.keys(item)) {
          if (!seen.has(key)) {
            seen.add(key)
            keys.push(key)
          }
        }
      }
      if (keys.length === 0) throw new Error('JSON 对象中没有可转换的字段')

      const rows: unknown[][] = [keys]
      for (const item of parsed) {
        if (isPlainObject(item)) {
          rows.push(keys.map((key) => normalizeJsonCell(item[key])))
        } else {
          rows.push(keys.map((_, index) => (index === 0 ? normalizeJsonCell(item) : '')))
        }
      }
      return { rows, dataRowCount: parsed.length }
    }

    if (Array.isArray(firstContent)) {
      const width = parsed.reduce<number>(
        (max, item) => (Array.isArray(item) ? Math.max(max, item.length) : max),
        0,
      )
      if (width === 0) throw new Error('JSON 中没有可转换的数据')
      const rows = parsed.map((item) => {
        const row = Array.isArray(item) ? item.map(normalizeJsonCell) : [normalizeJsonCell(item)]
        while (row.length < width) row.push('')
        return row
      })
      return { rows, dataRowCount: rows.length }
    }

    const rows: unknown[][] = [['value']]
    for (const item of parsed) rows.push([normalizeJsonCell(item)])
    return { rows, dataRowCount: parsed.length }
  }

  if (isPlainObject(parsed)) {
    const keys = Object.keys(parsed)
    if (keys.length === 0) throw new Error('JSON 对象中没有可转换的字段')
    return {
      rows: [keys, keys.map((key) => normalizeJsonCell(parsed[key]))],
      dataRowCount: 1,
    }
  }

  throw new Error('JSON 需为对象数组、二维数组或对象，暂不支持单个原始值')
}

export function normalizeJsonCell(value: unknown): unknown {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return value
}

function normalizeCellForJson(value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return value
}

/** 将表格行数据（首行为表头）转换为对象数组，供 JSON 导出。 */
export function rowsToJsonRecords(rows: unknown[][]): Record<string, unknown>[] {
  if (rows.length === 0) throw new Error('表格中没有可转换的数据')
  const headerRow = rows[0] ?? []
  const dataRows = rows
    .slice(1)
    .filter((row) => row.some((cell) => !isBlankCell(cell)))
  if (dataRows.length === 0) throw new Error('表格只有表头，没有可转换的数据')

  let columnCount = Math.max(
    headerRow.length,
    ...dataRows.map((row) => row.length),
  )
  while (
    columnCount > 1
    && isBlankCell(headerRow[columnCount - 1])
    && dataRows.every((row) => isBlankCell(row[columnCount - 1]))
  ) {
    columnCount -= 1
  }

  const usedKeys = new Set<string>()
  const keys: string[] = []
  for (let index = 0; index < columnCount; index += 1) {
    const raw = headerRow[index]
    const base = isBlankCell(raw) ? `列${index + 1}` : String(raw).trim() || `列${index + 1}`
    let candidate = base
    let suffix = 2
    while (usedKeys.has(candidate)) {
      candidate = `${base}_${suffix}`
      suffix += 1
    }
    usedKeys.add(candidate)
    keys.push(candidate)
  }

  return dataRows.map((row) => {
    const record: Record<string, unknown> = {}
    keys.forEach((key, index) => {
      record[key] = normalizeCellForJson(row[index])
    })
    return record
  })
}