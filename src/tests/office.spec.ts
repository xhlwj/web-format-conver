import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  OFFICE_UPLOAD_ACCEPT,
  buildDocxHtmlDocument,
  buildRowsFromJson,
  getOfficeErrorMessage,
  getOfficeInputKind,
  getOfficeMismatchMessage,
  getOfficeOutputName,
  getOfficeUploadMessage,
  getSameFormatMessage,
  getTableSourceFormat,
  getWordSourceFormat,
  isLegacyDocFile,
  isSupportedDocxFile,
  isSupportedTableFile,
  planOfficeUpload,
  rowsToJsonRecords,
} from '../utils/office'
import { convertTableBuffer } from '../utils/officeTable'

function encode(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function decode(buffer: ArrayBuffer): string {
  // ignoreBOM: true 保留 BOM，便于断言 UTF-8 BOM 是否正确写入。
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array(buffer))
}

function toArrayBuffer(value: unknown): ArrayBuffer {
  if (value instanceof ArrayBuffer) return value
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
  }
  throw new Error('unsupported xlsx output')
}

function makeXlsx(sheets: Record<string, unknown[][]>, bookType: 'xlsx' | 'biff8' = 'xlsx'): ArrayBuffer {
  const workbook = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name)
  }
  return toArrayBuffer(XLSX.write(workbook, { type: 'array', bookType }))
}

describe('办公文档识别', () => {
  it('按扩展名识别表格格式，并支持常见 MIME', () => {
    expect(getTableSourceFormat({ name: '报表.XLSX', type: '' })).toBe('xlsx')
    expect(getTableSourceFormat({ name: 'legacy.xls', type: 'application/octet-stream' })).toBe('xls')
    expect(getTableSourceFormat({ name: 'data.csv', type: 'application/vnd.ms-excel' })).toBe('csv')
    expect(getTableSourceFormat({ name: 'export.json', type: '' })).toBe('json')
    expect(getTableSourceFormat({ name: 'noext', type: 'text/csv' })).toBe('csv')
    expect(isSupportedTableFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false)
    expect(isSupportedTableFile({ name: 'photo.png', type: 'image/png' })).toBe(false)
  })

  it('接受 DOCX 与旧版 .doc，并识别对应版本', () => {
    expect(isSupportedDocxFile({ name: '合同.DOCX', type: '' })).toBe(true)
    expect(isSupportedDocxFile({ name: 'noext', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBe(true)
    expect(isSupportedDocxFile({ name: 'old.doc', type: 'application/msword' })).toBe(true)
    expect(isSupportedDocxFile({ name: 'old.DOC', type: '' })).toBe(true)
    expect(isSupportedDocxFile({ name: 'noext-doc', type: 'application/msword' })).toBe(true)
    expect(isSupportedDocxFile({ name: 'fake.docx.exe', type: '' })).toBe(false)
    expect(isSupportedDocxFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false)
    expect(isLegacyDocFile({ name: 'old.DOC' })).toBe(true)
    expect(isLegacyDocFile({ name: 'new.docx' })).toBe(false)
    expect(getWordSourceFormat({ name: 'old.doc', type: '' })).toBe('doc')
    expect(getWordSourceFormat({ name: 'new.docx', type: '' })).toBe('docx')
    expect(getWordSourceFormat({ name: 'noext', type: 'application/msword' })).toBe('doc')
  })
})

describe('办公文档上传自动切换功能', () => {
  it('统一 accept 同时覆盖表格与 Word 格式', () => {
    for (const token of ['.xlsx', '.xls', '.csv', '.json', '.docx', '.doc', 'text/csv', 'application/msword']) {
      expect(OFFICE_UPLOAD_ACCEPT).toContain(token)
    }
  })

  it('识别表格与 Word 文件并过滤不支持的格式', () => {
    expect(getOfficeInputKind({ name: '报表.XLSX', type: '' })).toBe('table')
    expect(getOfficeInputKind({ name: 'data.json', type: '' })).toBe('table')
    expect(getOfficeInputKind({ name: 'noext', type: 'text/csv' })).toBe('table')
    expect(getOfficeInputKind({ name: '合同.DOCX', type: '' })).toBe('docx')
    expect(getOfficeInputKind({ name: 'old.DOC', type: '' })).toBe('docx')
    expect(getOfficeInputKind({ name: 'photo.png', type: 'image/png' })).toBeUndefined()
    expect(getOfficeInputKind({ name: 'notes.txt', type: 'text/plain' })).toBeUndefined()
  })

  it('表格自动切换到表格互转，Word 自动切换到 Word 转文本', () => {
    const tables = [{ name: '报表.xlsx', type: '' }, { name: 'data.json', type: '' }]
    const tablePlan = planOfficeUpload(tables)
    expect(tablePlan.table).toEqual(tables)
    expect(tablePlan.docx).toEqual([])
    expect(tablePlan.operation).toBe('table')

    const docs = [{ name: '合同.docx', type: '' }]
    const docxPlan = planOfficeUpload(docs)
    expect(docxPlan.docx).toEqual(docs)
    expect(docxPlan.table).toEqual([])
    expect(docxPlan.operation).toBe('docx')
  })

  it('混合上传仅接收首个文件对应的类型，其他类型进入 mismatched', () => {
    const plan = planOfficeUpload([
      { name: 'bad.txt', type: 'text/plain' },
      { name: 'data.csv', type: '' },
      { name: 'doc.docx', type: '' },
    ])
    expect(plan.rejected.map((file) => file.name)).toEqual(['bad.txt'])
    expect(plan.table.map((file) => file.name)).toEqual(['data.csv'])
    expect(plan.docx).toEqual([])
    expect(plan.mismatched.map((file) => file.name)).toEqual(['doc.docx'])
    expect(plan.operation).toBe('table')

    const docxFirst = planOfficeUpload([
      { name: 'doc.docx', type: '' },
      { name: 'data.csv', type: '' },
    ])
    expect(docxFirst.operation).toBe('docx')
    expect(docxFirst.table).toEqual([])
    expect(docxFirst.docx.map((file) => file.name)).toEqual(['doc.docx'])
    expect(docxFirst.mismatched.map((file) => file.name)).toEqual(['data.csv'])

    expect(planOfficeUpload([{ name: 'bad.txt', type: 'text/plain' }]).operation).toBeUndefined()
  })

  it('已锁定任务类型时只接收同类型文件，其他类型不切换功能', () => {
    const lockedTable = planOfficeUpload([{ name: 'doc.docx', type: '' }], 'table')
    expect(lockedTable.table).toEqual([])
    expect(lockedTable.docx).toEqual([])
    expect(lockedTable.mismatched.map((file) => file.name)).toEqual(['doc.docx'])
    expect(lockedTable.operation).toBeUndefined()

    const lockedDocx = planOfficeUpload([{ name: 'data.xlsx', type: '' }], 'docx')
    expect(lockedDocx.mismatched.map((file) => file.name)).toEqual(['data.xlsx'])
    expect(lockedDocx.operation).toBeUndefined()

    const accepted = planOfficeUpload([
      { name: 'a.docx', type: '' },
      { name: 'b.doc', type: '' },
      { name: 'data.csv', type: '' },
    ], 'docx')
    expect(accepted.docx.map((file) => file.name)).toEqual(['a.docx', 'b.doc'])
    expect(accepted.mismatched.map((file) => file.name)).toEqual(['data.csv'])
    expect(accepted.operation).toBe('docx')
  })

  it('添加提示包含数量、自动切换与类型限制说明', () => {
    expect(getOfficeUploadMessage({ accepted: 0, tableCount: 0, docxCount: 0 }, 'table', 'table')).toBeUndefined()
    expect(getOfficeUploadMessage({ accepted: 1, tableCount: 0, docxCount: 1 }, 'table', 'docx'))
      .toBe('已添加 1 个 Word 文档，已切换到「Word 转文本」')
    expect(getOfficeUploadMessage({ accepted: 2, tableCount: 1, docxCount: 1 }, 'table', 'table'))
      .toBe('已添加 1 个表格文件、1 个 Word 文档')
    expect(getOfficeMismatchMessage('table')).toBe('当前任务仅支持继续添加表格文件')
    expect(getOfficeMismatchMessage('docx')).toBe('当前任务仅支持继续添加 Word 文档')
  })
})

describe('办公文档输出命名与错误提示', () => {
  it('复用通用文件名去扩展名并生成新扩展名', () => {
    expect(getOfficeOutputName('季度 报表.xlsx', 'csv')).toBe('季度 报表.csv')
    expect(getOfficeOutputName('notes', 'txt')).toBe('notes.txt')
    expect(getOfficeOutputName('.hidden.csv', 'json')).toBe('.hidden.json')
  })

  it('同格式转换给出明确中文提示，未知异常按上下文映射', () => {
    expect(getSameFormatMessage('csv')).toContain('已经是 CSV 格式')
    expect(getOfficeErrorMessage(new Error('已经是 XLSX 格式'), '失败')).toBe('已经是 XLSX 格式')
    expect(getOfficeErrorMessage(new Error('Unsupported ZIP'), '失败', 'docx')).toContain('无法解析该 Word 文档')
    expect(getOfficeErrorMessage(new Error('bad password'), '失败', 'table')).toContain('文件已加密')
    expect(getOfficeErrorMessage(new Error('unknown'), '默认失败', 'table')).toBe('无法解析该表格文件，请确认文件完整且格式正确')
    expect(getOfficeErrorMessage(null, '默认失败')).toBe('默认失败')
  })

  it('HTML 文档包装会转义标题并保留正文', () => {
    const html = buildDocxHtmlDocument('周报 <A & B>', '<h1>标题</h1><p>正文</p>')
    expect(html).toContain('<title>周报 &lt;A &amp; B&gt;</title>')
    expect(html).toContain('<h1>标题</h1><p>正文</p>')
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('charset="UTF-8"')
  })
})

describe('JSON 表格规范化', () => {
  it('对象数组按首次出现顺序合并字段，嵌套对象转为 JSON 字符串', () => {
    const { rows, dataRowCount } = buildRowsFromJson([
      { name: '张三', age: 28, tags: ['a', 'b'] },
      { name: '李四', extra: true },
    ])
    expect(rows).toEqual([
      ['name', 'age', 'tags', 'extra'],
      ['张三', 28, '["a","b"]', ''],
      ['李四', '', '', true],
    ])
    expect(dataRowCount).toBe(2)
  })

  it('支持二维数组、单对象与原始值数组', () => {
    expect(buildRowsFromJson([[1, 2], [3]]).rows).toEqual([[1, 2], [3, '']])
    expect(buildRowsFromJson({ id: 1, ok: true })).toEqual({
      rows: [['id', 'ok'], [1, true]],
      dataRowCount: 1,
    })
    expect(buildRowsFromJson(['甲', '乙'])).toEqual({
      rows: [['value'], ['甲'], ['乙']],
      dataRowCount: 2,
    })
  })

  it('空数据与非表格 JSON 给出明确提示', () => {
    expect(() => buildRowsFromJson([])).toThrow('JSON 中没有可转换的数据')
    expect(() => buildRowsFromJson({})).toThrow('JSON 对象中没有可转换的字段')
    expect(() => buildRowsFromJson('text')).toThrow('JSON 需为对象数组')
  })

  it('行数据转对象数组时处理空表头与重复表头', () => {
    const records = rowsToJsonRecords([
      ['name', '', 'name'],
      ['张三', 18, '别名'],
      [null, null, null],
    ])
    expect(records).toEqual([{ name: '张三', 列2: 18, name_2: '别名' }])
    expect(() => rowsToJsonRecords([['name', 'age']])).toThrow('只有表头')
  })
})

describe('表格文件转换', () => {
  const csv = '\uFEFF姓名,城市,编号\n张三,深圳,00123\n李四,上海,00456\n'
  const json = JSON.stringify([
    { name: '张三', age: 28, active: true },
    { name: '李四', age: 35, active: false },
  ])

  it('CSV 转 JSON 保留原始文本（包括前导 0）', () => {
    const output = convertTableBuffer(encode(csv), '名单.csv', 'csv', 'json')
    expect(output.outputName).toBe('名单.json')
    expect(output.mime).toContain('application/json')
    expect(output.note).toBe('已生成 2 条记录')
    expect(JSON.parse(decode(output.data))).toEqual([
      { 姓名: '张三', 城市: '深圳', 编号: '00123' },
      { 姓名: '李四', 城市: '上海', 编号: '00456' },
    ])
  })

  it('CSV 转 XLSX 生成 Sheet1 并保留文本', () => {
    const output = convertTableBuffer(encode(csv), '名单.csv', 'csv', 'xlsx')
    expect(output.outputName).toBe('名单.xlsx')
    expect(output.icon).toBe('lucide:sheet')
    const workbook = XLSX.read(new Uint8Array(output.data), { type: 'array' })
    expect(workbook.SheetNames).toEqual(['Sheet1'])
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets.Sheet1, { header: 1 })
    expect(rows).toEqual([
      ['姓名', '城市', '编号'],
      ['张三', '深圳', '00123'],
      ['李四', '上海', '00456'],
    ])
  })

  it('JSON 转 XLSX 与 CSV，保持字段和布尔/数字类型', () => {
    const xlsx = convertTableBuffer(encode(json), 'users.json', 'json', 'xlsx')
    expect(xlsx.note).toBe('工作表「Sheet1」· 2 行')
    const workbook = XLSX.read(new Uint8Array(xlsx.data), { type: 'array' })
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets.Sheet1, { header: 1 })
    expect(rows).toEqual([
      ['name', 'age', 'active'],
      ['张三', 28, true],
      ['李四', 35, false],
    ])

    const csvOutput = convertTableBuffer(encode(json), 'users.json', 'json', 'csv')
    expect(csvOutput.note).toBe('已生成 2 行数据')
    expect(decode(csvOutput.data).charCodeAt(0)).toBe(0xfeff)
    const csvText = decode(csvOutput.data).slice(1)
    expect(csvText).toContain('张三,28,TRUE')
    expect(csvText).toContain('李四,35,FALSE')
  })

  it('XLSX 转 CSV 与 JSON，多工作表时只取第一个工作表', () => {
    const workbook = makeXlsx({
      汇总: [['项目', '金额'], ['差旅', 1200], ['餐费', 300]],
      明细: [['备注'], ['不会被导出']],
    })
    const csvOutput = convertTableBuffer(workbook, '报销.xlsx', 'xlsx', 'csv')
    expect(csvOutput.note).toBe('已取首个工作表 · 3 行')
    expect(decode(csvOutput.data).slice(1)).toContain('项目,金额')
    expect(decode(csvOutput.data)).toContain('差旅,1200')
    expect(decode(csvOutput.data)).not.toContain('不会被导出')

    const jsonOutput = convertTableBuffer(workbook, '报销.xlsx', 'xlsx', 'json')
    expect(JSON.parse(decode(jsonOutput.data))).toEqual([
      { 项目: '差旅', 金额: 1200 },
      { 项目: '餐费', 金额: 300 },
    ])
  })

  it('旧版 XLS 可转换为 XLSX', () => {
    const xls = makeXlsx({ Data: [['a', 'b'], [1, 2]] }, 'biff8')
    const output = convertTableBuffer(xls, 'legacy.xls', 'xls', 'xlsx')
    expect(output.outputName).toBe('legacy.xlsx')
    const workbook = XLSX.read(new Uint8Array(output.data), { type: 'array' })
    expect(workbook.SheetNames).toEqual(['Sheet1'])
    expect(XLSX.utils.sheet_to_json(workbook.Sheets.Sheet1, { header: 1 })).toEqual([['a', 'b'], [1, 2]])
  })

  it('同格式输入、空文件、损坏内容与空表均给出中文错误', () => {
    expect(() => convertTableBuffer(encode(csv), 'a.csv', 'csv', 'csv')).toThrow('请切换目标格式')
    expect(() => convertTableBuffer(encode(''), 'a.csv', 'csv', 'json')).toThrow('文件内容为空')
    expect(() => convertTableBuffer(encode('  '), 'a.csv', 'csv', 'json')).toThrow('CSV 文件为空')
    expect(() => convertTableBuffer(encode('{bad json'), 'a.json', 'json', 'csv')).toThrow('JSON 格式有误')
    expect(() => convertTableBuffer(encode(''), 'a.json', 'json', 'xlsx')).toThrow('文件内容为空')
    expect(() => convertTableBuffer(encode('[]'), 'a.json', 'json', 'xlsx')).toThrow('JSON 中没有可转换的数据')
    expect(() => convertTableBuffer(encode('name,age\n'), 'a.csv', 'csv', 'json')).toThrow('只有表头')
    expect(() => convertTableBuffer(encode('姓名,城市\n'), 'a.csv', 'csv', 'xlsx')).not.toThrow()
  })

  it('XLSX 只有表头时导出 JSON 会提示没有数据行', () => {
    const workbook = makeXlsx({ Sheet1: [['name', 'age']] })
    expect(() => convertTableBuffer(workbook, 'empty.xlsx', 'xlsx', 'json')).toThrow('只有表头')
    const csvOutput = convertTableBuffer(workbook, 'empty.xlsx', 'xlsx', 'csv')
    expect(decode(csvOutput.data).slice(1).trim()).toBe('name,age')
  })
})