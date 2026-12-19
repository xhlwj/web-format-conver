import * as XLSX from 'xlsx'

/**
 * 解析旧版 Word 97-2003 二进制 .doc 文件正文。
 *
 * 实现参考 Microsoft [MS-DOC] 的 FIB / Clx 片段表（Piece Table）结构：
 * - 复用 SheetJS 自带的 CFB（Compound File Binary）读取器解析 OLE 复合文档容器；
 * - 从 WordDocument 流读取 FIB 与正文片段；
 * - 读取 0Table / 1Table 中的 Clx 片段表，按 CP（字符位置）还原正文。
 * 仅提取正文纯文本，不还原字体、字号、表格线等复杂排版。
 */

const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const WORD_97_MAGIC = 0xa5ec
const WORD_95_MAGIC = 0xa5dc

const WINDOWS_1252_EXTRA: Record<number, string> = {
  0x80: '\u20ac',
  0x82: '\u201a',
  0x83: '\u0192',
  0x84: '\u201e',
  0x85: '\u2026',
  0x86: '\u2020',
  0x87: '\u2021',
  0x88: '\u02c6',
  0x89: '\u2030',
  0x8a: '\u0160',
  0x8b: '\u2039',
  0x8c: '\u0152',
  0x8e: '\u017d',
  0x91: '\u2018',
  0x92: '\u2019',
  0x93: '\u201c',
  0x94: '\u201d',
  0x95: '\u2022',
  0x96: '\u2013',
  0x97: '\u2014',
  0x98: '\u02dc',
  0x99: '\u2122',
  0x9a: '\u0161',
  0x9b: '\u203a',
  0x9c: '\u0153',
  0x9e: '\u017e',
  0x9f: '\u0178',
}

const CORRUPT_MESSAGE = '无法解析该 .doc 文件，请确认文件完整、未加密，且为有效的 Word 97-2003 文档'

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset]
    | (bytes[offset + 1] << 8)
    | (bytes[offset + 2] << 16)
    | (bytes[offset + 3] << 24)
  ) >>> 0
}

function toUint8Array(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
  }
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (Array.isArray(value)) return Uint8Array.from(value as number[])
  if (typeof value === 'string') {
    const result = new Uint8Array(value.length)
    for (let index = 0; index < value.length; index += 1) {
      result[index] = value.charCodeAt(index) & 0xff
    }
    return result
  }
  return null
}

function readStream(cfb: unknown, name: string): Uint8Array | null {
  try {
    const entry = XLSX.CFB.find(cfb as never, name) as { content?: unknown } | null
    if (!entry || entry.content == null) return null
    return toUint8Array(entry.content)
  } catch {
    return null
  }
}

function decodeCompressedByte(byte: number): string {
  return WINDOWS_1252_EXTRA[byte] ?? String.fromCharCode(byte)
}

/** 判断二进制内容是否为 OLE 复合文档（.doc / .xls 等旧版 Office 容器）。 */
export function isOleCompoundBuffer(data: ArrayBuffer): boolean {
  const bytes = new Uint8Array(data)
  return bytes.length >= OLE_SIGNATURE.length
    && OLE_SIGNATURE.every((value, index) => bytes[index] === value)
}

/** 清理 Word 二进制正文中的字段代码与控制字符，保留可见文本与段落换行。 */
export function cleanLegacyDocText(raw: string): string {
  const replacements: Record<string, string> = {
    '\u0002': '',
    '\u0005': '',
    '\u0007': '\t',
    '\u0008': '',
    '\u000a': '\n',
    '\u000b': '\n',
    '\u000c': '\n',
    '\u000d': '\n',
    '\u001e': '\u2011',
    '\u001f': '',
  }
  // 每个单元格结束标记为 \x07，转为制表符；表格行结束由段落属性中的 fTtp 标记替换为换行。
  let text = raw.replace(/[\u0002\u0005\u0007\u0008\u000a\u000b\u000c\u000d\u001e\u001f]/g, (char) => replacements[char] ?? '')

  // Word 域代码结构：\x13 指令 \x14 显示结果 \x15。保留显示结果，去掉无结果的域。
  let previous = ''
  while (previous !== text) {
    previous = text
    text = text.replace(/\u0013[^\u0013\u0014\u0015]*\u0014?([^\u0013\u0014\u0015]*)\u0015/g, '$1')
  }

  return text
    .replace(/[\u0000-\u0006\u0008\u000e-\u001d\u007f]/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
}

interface WordPiece {
  cpStart: number
  cpEnd: number
  startFilePos: number
  endFilePos: number
  bytesPerChar: number
  text: string
}

/** 将 Word 表格行结束段落（sprm 0x2417 / fTtp）的结束标记替换为换行，保留单元格之间的制表符。 */
function applyTableRowBreaks(wordStream: Uint8Array, tableStream: Uint8Array, pieces: WordPiece[]): void {
  if (wordStream.length < 0x010a) return
  const fcPlcfbtePapx = readUint32LE(wordStream, 0x0102)
  const lcbPlcfbtePapx = readUint32LE(wordStream, 0x0106)
  if (lcbPlcfbtePapx < 12 || fcPlcfbtePapx + lcbPlcfbtePapx > tableStream.length) return

  const blockCount = (lcbPlcfbtePapx - 4) / 8
  if (!Number.isInteger(blockCount) || blockCount <= 0) return
  const blockNumbersOffset = fcPlcfbtePapx + (blockCount + 1) * 4

  const replaceRange = (start: number, end: number) => {
    if (end <= start) return
    const startIndex = pieces.findIndex((piece) => start <= piece.endFilePos)
    const endIndex = pieces.findIndex((piece) => end <= piece.endFilePos)
    if (startIndex < 0 || endIndex < 0) return
    for (let index = startIndex; index <= endIndex; index += 1) {
      const piece = pieces[index]
      const rangeStart = Math.max(start, piece.startFilePos)
      const rangeEnd = Math.min(end, piece.endFilePos)
      if (rangeEnd <= rangeStart) continue
      const charStart = Math.round((rangeStart - piece.startFilePos) / piece.bytesPerChar)
      const charEnd = Math.round((rangeEnd - piece.startFilePos) / piece.bytesPerChar)
      if (charEnd <= charStart) continue
      piece.text = piece.text.slice(0, charStart) + '\n'.repeat(charEnd - charStart) + piece.text.slice(charEnd)
    }
  }

  for (let blockIndex = 0; blockIndex < blockCount; blockIndex += 1) {
    const blockNumber = readUint32LE(tableStream, blockNumbersOffset + blockIndex * 4)
    const pageStart = blockNumber * 512
    if (pageStart + 512 > wordStream.length) continue
    const runCount = wordStream[pageStart + 511]
    if (runCount === 0 || runCount > 100) continue

    for (let run = 0; run < runCount; run += 1) {
      const rangeStart = readUint32LE(wordStream, pageStart + run * 4)
      const rangeEnd = readUint32LE(wordStream, pageStart + (run + 1) * 4)
      if (rangeEnd <= rangeStart) continue

      const cbLocation = (runCount + 1) * 4 + run * 13
      if (cbLocation >= 511) continue
      const cbIndex = wordStream[pageStart + cbLocation] * 2
      if (cbIndex + 1 >= 511) continue

      let grpStart: number
      let grpEnd: number
      const cb = wordStream[pageStart + cbIndex]
      if (cb !== 0) {
        grpStart = cbIndex + 1
        grpEnd = cbIndex + 2 * cb
      } else {
        const cb2 = wordStream[pageStart + cbIndex + 1]
        grpStart = cbIndex + 2
        grpEnd = cbIndex + 2 + 2 * cb2
      }
      grpStart += 2 // 跳过 istd（段落样式索引）
      if (grpStart >= grpEnd || grpEnd > 512) continue

      let isRowEnd = false
      let offset = grpStart
      while (offset + 1 < grpEnd) {
        const sprm = readUint16LE(wordStream, pageStart + offset)
        offset += 2
        const spra = (sprm >> 13) & 0x07
        if (sprm === 0x2417) isRowEnd = true
        if (spra === 0 || spra === 1) offset += 1
        else if (spra === 2 || spra === 4 || spra === 5) offset += 2
        else if (spra === 3) offset += 4
        else if (spra === 6) {
          if (offset >= grpEnd) break
          offset += wordStream[pageStart + offset] + 1
        } else if (spra === 7) offset += 3
        else break
      }
      if (isRowEnd) replaceRange(rangeStart, rangeEnd)
    }
  }
}

/**
 * 从旧版 .doc 二进制内容提取正文纯文本。
 * 失败时抛出中文错误信息，便于直接展示给用户。
 */
export function extractLegacyDocText(data: ArrayBuffer): string {
  if (data.byteLength === 0) throw new Error('文件内容为空，无法转换')
  if (!isOleCompoundBuffer(data)) throw new Error(CORRUPT_MESSAGE)

  let cfb: unknown
  try {
    cfb = XLSX.CFB.read(new Uint8Array(data), { type: 'array' })
  } catch {
    throw new Error(CORRUPT_MESSAGE)
  }

  const wordStream = readStream(cfb, 'WordDocument')
  if (!wordStream || wordStream.length < 0x01aa) throw new Error(CORRUPT_MESSAGE)

  const magic = readUint16LE(wordStream, 0)
  if (magic === WORD_95_MAGIC) {
    throw new Error('暂不支持 Word 95 及更早版本的 .doc 文件，请在 Word / WPS 中另存为 .docx 后再转换')
  }
  if (magic !== WORD_97_MAGIC) throw new Error(CORRUPT_MESSAGE)

  const flags = readUint16LE(wordStream, 0x0a)
  const useOneTable = (flags & 0x0200) !== 0
  const tableStream = readStream(cfb, useOneTable ? '1Table' : '0Table')
    ?? readStream(cfb, useOneTable ? '0Table' : '1Table')
  if (!tableStream) throw new Error(CORRUPT_MESSAGE)

  const ccpText = readUint32LE(wordStream, 0x4c)
  if (ccpText === 0) throw new Error('文档中没有可提取的文字内容')

  const fcClx = readUint32LE(wordStream, 0x01a2)
  if (fcClx >= tableStream.length) throw new Error(CORRUPT_MESSAGE)

  let position = fcClx
  while (position < tableStream.length && tableStream[position] === 0x01) {
    if (position + 3 > tableStream.length) throw new Error(CORRUPT_MESSAGE)
    const skipLength = readUint16LE(tableStream, position + 1)
    position += 3 + skipLength
  }
  if (position + 5 > tableStream.length || tableStream[position] !== 0x02) {
    throw new Error(CORRUPT_MESSAGE)
  }

  position += 1
  const plcLength = readUint32LE(tableStream, position)
  position += 4
  if (plcLength < 4 || position + plcLength > tableStream.length) throw new Error(CORRUPT_MESSAGE)

  const pieceCount = (plcLength - 4) / 12
  if (!Number.isInteger(pieceCount) || pieceCount <= 0) throw new Error(CORRUPT_MESSAGE)

  const cpTableStart = position
  const pcdTableStart = cpTableStart + (pieceCount + 1) * 4
  const plcEnd = cpTableStart + plcLength

  const pieces: WordPiece[] = []
  let coveredCp = 0

  for (let index = 0; index < pieceCount; index += 1) {
    const cpStart = readUint32LE(tableStream, cpTableStart + index * 4)
    const cpEnd = readUint32LE(tableStream, cpTableStart + (index + 1) * 4)
    const pcdOffset = pcdTableStart + index * 8
    if (cpEnd < cpStart || pcdOffset + 8 > plcEnd) throw new Error(CORRUPT_MESSAGE)

    let charCount = cpEnd - cpStart
    // 正文范围只需要前 ccpText 个字符，跳过超出正文的页眉页脚等片段。
    if (coveredCp >= ccpText) break
    if (coveredCp + charCount > ccpText) charCount = ccpText - coveredCp
    if (charCount === 0) continue

    const fcValue = readUint32LE(tableStream, pcdOffset + 2)
    const compressed = (fcValue & 0x40000000) !== 0
    const bytesPerChar = compressed ? 1 : 2
    const fileOffset = compressed ? Math.floor((fcValue & 0x3fffffff) / 2) : fcValue
    const byteLength = compressed ? charCount : charCount * 2
    if (fileOffset + byteLength > wordStream.length) throw new Error(CORRUPT_MESSAGE)

    let chunk = ''
    if (compressed) {
      for (let i = 0; i < charCount; i += 1) {
        chunk += decodeCompressedByte(wordStream[fileOffset + i])
      }
    } else {
      for (let i = 0; i < charCount; i += 1) {
        chunk += String.fromCharCode(readUint16LE(wordStream, fileOffset + i * 2))
      }
    }
    pieces.push({
      cpStart: coveredCp,
      cpEnd: coveredCp + charCount,
      startFilePos: fileOffset,
      endFilePos: fileOffset + byteLength,
      bytesPerChar,
      text: chunk,
    })
    coveredCp += charCount
  }

  try {
    applyTableRowBreaks(wordStream, tableStream, pieces)
  } catch {
    // 段落属性损坏时退回纯文本提取，不影响正文读取。
  }

  const text = cleanLegacyDocText(pieces.map((piece) => piece.text).join(''))
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim()

  if (!text) throw new Error('文档中没有可提取的文字内容')
  return text
}