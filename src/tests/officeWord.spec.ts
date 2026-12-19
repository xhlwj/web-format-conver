import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { cleanLegacyDocText, extractLegacyDocText, isOleCompoundBuffer } from '../utils/docBinary'
import { convertHtmlToMarkdown, plainTextToHtml, plainTextToMarkdown } from '../utils/htmlToMarkdown'

function toArrayBuffer(value: unknown): ArrayBuffer {
  if (value instanceof ArrayBuffer) return value
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
  }
  throw new Error('unsupported cfb output')
}

interface DocPieceInput {
  text: string
  compressed?: boolean
}

/** 在测试中构造一个最小可用的 Word 97-2003 OLE 二进制 .doc（包含 FIB、Clx 片段表与混合编码片段）。 */
function makeLegacyDoc(pieces: DocPieceInput[]): ArrayBuffer {
  const wordStream = new Uint8Array(0x800)
  const wdView = new DataView(wordStream.buffer)
  wdView.setUint16(0, 0xa5ec, true)
  wdView.setUint16(0x0a, 0x0200, true) // 使用 1Table
  wdView.setUint32(0x1a2, 0, true) // fcClx

  const totalCp = pieces.reduce((sum, piece) => sum + piece.text.length, 0)
  wdView.setUint32(0x4c, totalCp, true)

  const cpValues: number[] = [0]
  const pcds: { fcValue: number }[] = []
  let unicodeOffset = 0x400
  let compressedOffset = 0x700
  let cpCursor = 0

  for (const piece of pieces) {
    const { text } = piece
    if (piece.compressed) {
      for (let index = 0; index < text.length; index += 1) {
        wordStream[compressedOffset + index] = text.charCodeAt(index) & 0xff
      }
      pcds.push({ fcValue: 0x40000000 | (compressedOffset * 2) })
      compressedOffset += text.length
    } else {
      for (let index = 0; index < text.length; index += 1) {
        wdView.setUint16(unicodeOffset + index * 2, text.charCodeAt(index), true)
      }
      pcds.push({ fcValue: unicodeOffset })
      unicodeOffset += text.length * 2
    }
    cpCursor += text.length
    cpValues.push(cpCursor)
  }

  const plcLength = (pieces.length + 1) * 4 + pieces.length * 8
  const tableStream = new Uint8Array(5 + plcLength)
  const tbView = new DataView(tableStream.buffer)
  tableStream[0] = 0x02
  tbView.setUint32(1, plcLength, true)
  let offset = 5
  for (const cp of cpValues) {
    tbView.setUint32(offset, cp, true)
    offset += 4
  }
  for (const pcd of pcds) {
    tbView.setUint32(offset + 2, pcd.fcValue, true)
    offset += 8
  }

  const cfb = XLSX.CFB.utils.cfb_new()
  XLSX.CFB.utils.cfb_add(cfb, 'WordDocument', wordStream)
  XLSX.CFB.utils.cfb_add(cfb, '1Table', tableStream)
  return toArrayBuffer(XLSX.CFB.write(cfb, { type: 'array' }))
}

describe('旧版 .doc 二进制正文解析', () => {
  it('识别 OLE 容器并还原 Unicode 与压缩编码混合的正文片段', () => {
    const doc = makeLegacyDoc([
      { text: 'Hello ', compressed: true },
      { text: '世界\rSecond line\r' },
    ])
    expect(isOleCompoundBuffer(doc)).toBe(true)
    expect(extractLegacyDocText(doc)).toBe('Hello 世界\nSecond line')
  })

  it('清理 Word 控制字符与域代码，保留域显示结果', () => {
    const raw = '\u0013 PAGE \u00143\u0015\u0007A\u001fB\r\u0013 SEQ CHAPTER \\h \\r 1\u0015End\r'
    expect(cleanLegacyDocText(raw)).toBe('3\tAB\nEnd\n')
    // 表格单元格标记统一转制表符；行结束换行由段落属性（fTtp）在解析阶段标记。
    expect(cleanLegacyDocText('a\u0007b\u0007\u0007c\u0007d\u0007\u0007\r')).toBe('a\tb\t\tc\td\n')
  })

  it('空内容、损坏内容与非 OLE 内容给出中文错误', () => {
    expect(() => extractLegacyDocText(new ArrayBuffer(0))).toThrow('文件内容为空')
    expect(() => extractLegacyDocText(new TextEncoder().encode('not a doc').buffer)).toThrow('无法解析该 .doc 文件')
    expect(() => extractLegacyDocText(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).buffer)).toThrow('无法解析该 .doc 文件')
  })

  it('空正文文档提示没有可提取的文字', () => {
    const doc = makeLegacyDoc([{ text: '' }])
    expect(() => extractLegacyDocText(doc)).toThrow('文档中没有可提取的文字内容')
  })
})

describe('HTML 转 Markdown', () => {
  it('转换标题、段落、强调、链接、嵌套列表与表格', () => {
    const html = [
      '<h1>项目周报</h1>',
      '<p>本周完成 <strong>加粗</strong> 与 <em>斜体</em>，见 <a href="https://example.com/a b">链接</a>。</p>',
      '<ul><li>第一项<ul><li>子项</li></ul></li><li>第二项</li></ul>',
      '<table><tr><td><p>模块</p></td><td><p>状态</p></td></tr>',
      '<tr><td><p>表格互转</p></td><td><p>已完成</p></td></tr></table>',
      '<p>END</p>',
    ].join('')
    const md = convertHtmlToMarkdown(html)
    expect(md).toContain('# 项目周报')
    expect(md).toContain('**加粗**')
    expect(md).toContain('*斜体*')
    expect(md).toContain('[链接](https://example.com/a%20b)')
    expect(md).toContain('- 第一项\n  - 子项\n- 第二项')
    expect(md).toContain('| 模块 | 状态 |\n| --- | --- |\n| 表格互转 | 已完成 |')
    expect(md).toContain('END\n')
  })

  it('转义正文中的 Markdown 符号与表格中的竖线', () => {
    const md = convertHtmlToMarkdown(
      '<p>2 * 3 _x_ [a] &lt;tag&gt; &amp; `code`</p><table><tr><td>a|b</td></tr><tr><td>c<br>d</td></tr></table>',
    )
    expect(md).toContain('2 \\* 3 \\_x\\_ \\[a\\] &lt;tag&gt; & \\`code\\`')
    expect(md).toContain('| a\\|b |')
    expect(md).toContain('| c<br>d |')
  })

  it('支持有序列表、引用与代码块，空 HTML 返回空字符串', () => {
    const md = convertHtmlToMarkdown('<ol><li>甲</li><li>乙</li></ol><blockquote><p>引用</p></blockquote><pre>const a = 1\nconst b = 2</pre>')
    expect(md).toContain('1. 甲\n2. 乙')
    expect(md).toContain('> 引用')
    expect(md).toContain('```\nconst a = 1\nconst b = 2\n```')
    expect(convertHtmlToMarkdown('   ')).toBe('')
  })
})

describe('旧版 .doc 纯文本导出辅助', () => {
  it('纯文本转 HTML 会转义特殊字符并按行生成段落', () => {
    const html = plainTextToHtml('第一行 <A&B>\n\n第二行 "引号"')
    expect(html).toBe('<p>第一行 &lt;A&amp;B&gt;</p><p>第二行 &quot;引号&quot;</p>')
  })

  it('纯文本转 Markdown 会转义行首语法与行内符号', () => {
    const md = plainTextToMarkdown('# 标题\n- 列表项\n1. 编号\n普通 *文本* <tag>\n---')
    expect(md).toBe('\\# 标题\n\n\\- 列表项\n\n1\\. 编号\n\n普通 \\*文本\\* &lt;tag&gt;\n\n\\---\n')
  })
})