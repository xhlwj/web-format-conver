import * as XLSX from 'xlsx'
import type { OfficeTableFormat, OfficeTableSourceFormat } from '../types/office'
import {
  OFFICE_TABLE_TARGET_META,
  buildRowsFromJson,
  getOfficeOutputName,
  getSameFormatMessage,
  rowsToJsonRecords,
} from './office'

export interface TableConversionOutput {
  data: ArrayBuffer
  outputName: string
  mime: string
  icon: string
  note: string
}

const encoder = new TextEncoder()

function encodeText(text: string): ArrayBuffer {
  const bytes = encoder.encode(text)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function toArrayBuffer(value: unknown): ArrayBuffer {
  if (value instanceof ArrayBuffer) return value
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
  }
  throw new Error('无法生成表格文件，请重试')
}

function decodeUtf8(data: ArrayBuffer): string {
  const text = new TextDecoder('utf-8').decode(new Uint8Array(data))
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function isBlankCell(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function readSheetRows(sheet: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  })
}

function hasContent(rows: unknown[][]): boolean {
  return rows.some((row) => row.some((cell) => !isBlankCell(cell)))
}

function computeColumnWidths(rows: unknown[][]): { wch: number }[] {
  const columnCount = rows.reduce((max, row) => Math.max(max, row.length), 0)
  const widths: { wch: number }[] = []
  for (let index = 0; index < columnCount; index += 1) {
    let maxLength = 8
    for (const row of rows) {
      const cell = row[index]
      if (cell === null || cell === undefined) continue
      const text = cell instanceof Date ? cell.toISOString() : String(cell)
      // 中文字符按 2 个宽度估算，避免导出后列过窄。
      const length = Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? 2 : 1), 0)
      maxLength = Math.max(maxLength, Math.min(42, length + 2))
    }
    widths.push({ wch: maxLength })
  }
  return widths
}

function buildXlsx(rows: unknown[][], sheetName: string): ArrayBuffer {
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = computeColumnWidths(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName)
  const output = XLSX.write(workbook, {
    type: 'array',
    bookType: 'xlsx',
    compression: true,
  })
  return toArrayBuffer(output)
}

function formatSheetName(name: string): string {
  const trimmed = name.trim() || 'Sheet1'
  return trimmed.length > 10 ? `${trimmed.slice(0, 9)}…` : trimmed
}

function buildCsvBuffer(csv: string): ArrayBuffer {
  // 带 UTF-8 BOM，便于 Excel 直接打开中文 CSV。
  return encodeText(`\uFEFF${csv}`)
}

function convertWorkbook(
  data: ArrayBuffer,
  sourceFormat: 'xlsx' | 'xls',
  target: OfficeTableFormat,
  outputName: string,
): TableConversionOutput {
  let workbook: XLSX.WorkBook
  try {
    workbook = XLSX.read(new Uint8Array(data), { type: 'array', cellDates: true })
  } catch {
    throw new Error('无法解析该表格文件，请确认文件完整且格式正确')
  }
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('表格文件中没有工作表')
  }

  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  if (!sheet) throw new Error('表格文件中没有工作表')

  let rows: unknown[][]
  try {
    rows = readSheetRows(sheet)
  } catch {
    throw new Error('读取工作表内容失败，请确认文件完整且格式正确')
  }
  if (!hasContent(rows)) throw new Error('工作表中没有可转换的数据')

  const meta = OFFICE_TABLE_TARGET_META[target]

  if (target === 'csv') {
    let csv: string
    try {
      csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false })
    } catch {
      throw new Error('导出 CSV 失败，请确认表格内容完整')
    }
    if (!csv.trim()) throw new Error('工作表中没有可转换的数据')
    return {
      data: buildCsvBuffer(csv),
      outputName,
      mime: meta.mime,
      icon: meta.icon,
      note: workbook.SheetNames.length > 1 ? `已取首个工作表 · ${rows.length} 行` : `工作表「${formatSheetName(sheetName)}」· ${rows.length} 行`,
    }
  }

  if (target === 'json') {
    const records = rowsToJsonRecords(rows)
    return {
      data: encodeText(`${JSON.stringify(records, null, 2)}\n`),
      outputName,
      mime: meta.mime,
      icon: meta.icon,
      note: `已生成 ${records.length} 条记录`,
    }
  }

  // 仅在 xls 输入时会走到这里：将首个工作表另存为 xlsx。
  return {
    data: buildXlsx(rows, 'Sheet1'),
    outputName,
    mime: meta.mime,
    icon: meta.icon,
    note: `工作表「${formatSheetName(sheetName)}」→ Sheet1`,
  }
}

function convertCsv(
  data: ArrayBuffer,
  target: Exclude<OfficeTableFormat, 'csv'>,
  outputName: string,
): TableConversionOutput {
  const text = decodeUtf8(data)
  if (!text.trim()) throw new Error('CSV 文件为空，无法转换')

  let workbook: XLSX.WorkBook
  try {
    // raw: true 保留原始文本，避免电话、编号等前导 0 被自动转成数字丢失。
    workbook = XLSX.read(text, { type: 'string', raw: true })
  } catch {
    throw new Error('无法解析该 CSV 文件，请检查内容格式')
  }
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  if (!sheet) throw new Error('CSV 文件中没有可转换的数据')

  const rows = readSheetRows(sheet)
    .map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : cell)))
    .filter((row) => row.some((cell) => !isBlankCell(cell)))
  if (rows.length === 0) throw new Error('CSV 文件中没有可转换的数据')

  const meta = OFFICE_TABLE_TARGET_META[target]
  if (target === 'json') {
    const records = rowsToJsonRecords(rows)
    return {
      data: encodeText(`${JSON.stringify(records, null, 2)}\n`),
      outputName,
      mime: meta.mime,
      icon: meta.icon,
      note: `已生成 ${records.length} 条记录`,
    }
  }

  return {
    data: buildXlsx(rows, 'Sheet1'),
    outputName,
    mime: meta.mime,
    icon: meta.icon,
    note: `工作表「Sheet1」· ${rows.length} 行`,
  }
}

function convertJson(
  data: ArrayBuffer,
  target: Exclude<OfficeTableFormat, 'json'>,
  outputName: string,
): TableConversionOutput {
  const text = decodeUtf8(data).trim()
  if (!text) throw new Error('JSON 文件为空，无法转换')

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 格式有误，请检查括号、引号与逗号后重试')
  }
  const { rows, dataRowCount } = buildRowsFromJson(parsed)
  const meta = OFFICE_TABLE_TARGET_META[target]

  if (target === 'csv') {
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false })
    if (!csv.trim()) throw new Error('JSON 中没有可转换的数据')
    return {
      data: buildCsvBuffer(csv),
      outputName,
      mime: meta.mime,
      icon: meta.icon,
      note: `已生成 ${dataRowCount} 行数据`,
    }
  }

  return {
    data: buildXlsx(rows, 'Sheet1'),
    outputName,
    mime: meta.mime,
    icon: meta.icon,
    note: `工作表「Sheet1」· ${dataRowCount} 行`,
  }
}

/** 同步执行表格格式转换，供 Worker 调用与单元测试复用。 */
export function convertTableBuffer(
  data: ArrayBuffer,
  sourceName: string,
  sourceFormat: OfficeTableSourceFormat,
  target: OfficeTableFormat,
): TableConversionOutput {
  if (data.byteLength === 0) throw new Error('文件内容为空，无法转换')
  if (sourceFormat === target) throw new Error(getSameFormatMessage(sourceFormat, target))

  const outputName = getOfficeOutputName(sourceName, target)

  if (sourceFormat === 'xlsx' || sourceFormat === 'xls') {
    return convertWorkbook(data, sourceFormat, target, outputName)
  }
  if (sourceFormat === 'csv') {
    return convertCsv(data, target as Exclude<OfficeTableFormat, 'csv'>, outputName)
  }
  return convertJson(data, target as Exclude<OfficeTableFormat, 'json'>, outputName)
}