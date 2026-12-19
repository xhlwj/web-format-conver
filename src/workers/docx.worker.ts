/// <reference lib="webworker" />

import mammoth from 'mammoth'
import type {
  DocxWorkerRequest,
  DocxWorkerResponse,
  OfficeDocxFormat,
  OfficeWordSourceFormat,
} from '../types/office'
import { extractLegacyDocText } from '../utils/docBinary'
import { convertHtmlToMarkdown, plainTextToHtml, plainTextToMarkdown } from '../utils/htmlToMarkdown'
import { getOfficeErrorMessage } from '../utils/office'

const workerScope = self as unknown as DedicatedWorkerGlobalScope

function post(message: DocxWorkerResponse): void {
  workerScope.postMessage(message)
}

function countWarnings(messages: { type: string }[] | undefined): number {
  return (messages ?? []).filter((item) => item.type === 'warning').length
}

function hasVisibleHtml(html: string): boolean {
  const textVisible = html.replace(/<[^>]*>/g, '').trim().length > 0
  return textVisible || /<(?:img|table|hr)\b/i.test(html)
}

/** 根据文件头识别真实 Word 容器，兼容扩展名与实际格式不一致的情况（如 .doc 实际为 DOCX）。 */
function sniffWordFormat(data: ArrayBuffer, declared: OfficeWordSourceFormat): OfficeWordSourceFormat {
  const bytes = new Uint8Array(data)
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    return 'docx'
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0xd0
    && bytes[1] === 0xcf
    && bytes[2] === 0x11
    && bytes[3] === 0xe0
  ) {
    return 'doc'
  }
  return declared
}

function convertLegacyDoc(data: ArrayBuffer, target: OfficeDocxFormat) {
  const text = extractLegacyDocText(data)
  if (target === 'txt') {
    return { content: `${text}\n`, warnings: 0 }
  }
  if (target === 'markdown') {
    const markdown = plainTextToMarkdown(text)
    if (!markdown.trim()) throw new Error('文档中没有可提取的文字内容')
    return { content: markdown, warnings: 0 }
  }
  const html = plainTextToHtml(text)
  if (!html.trim()) throw new Error('文档中没有可提取的文字内容')
  return { content: html, warnings: 0 }
}

async function convertDocx(data: ArrayBuffer, target: OfficeDocxFormat) {
  if (target === 'txt') {
    const result = await mammoth.extractRawText({ arrayBuffer: data })
    const text = result.value.trimEnd()
    if (!text.trim()) throw new Error('文档中没有可提取的文字内容')
    return { content: `${text}\n`, warnings: countWarnings(result.messages) }
  }

  const result = await mammoth.convertToHtml({ arrayBuffer: data })
  const html = result.value
  if (!html.trim() || !hasVisibleHtml(html)) {
    throw new Error('文档中没有可转换的内容')
  }
  if (target === 'markdown') {
    const markdown = convertHtmlToMarkdown(html)
    if (!markdown.trim()) throw new Error('文档中没有可转换的内容')
    return { content: markdown, warnings: countWarnings(result.messages) }
  }
  return { content: html, warnings: countWarnings(result.messages) }
}

workerScope.onmessage = async (event: MessageEvent<DocxWorkerRequest>) => {
  const { data, target, sourceFormat } = event.data
  try {
    post({ type: 'progress', progress: 12 })
    const actualFormat = sniffWordFormat(data, sourceFormat)
    const result = actualFormat === 'doc'
      ? convertLegacyDoc(data, target)
      : await convertDocx(data, target)
    post({ type: 'progress', progress: 88 })
    post({
      type: 'result',
      content: result.content,
      warnings: result.warnings,
      sourceFormat: actualFormat,
    })
  } catch (error) {
    post({
      type: 'error',
      message: getOfficeErrorMessage(error, 'Word 文档解析失败，请重试', 'docx'),
    })
  }
}