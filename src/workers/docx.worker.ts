/// <reference lib="webworker" />

import mammoth from 'mammoth'
import type { DocxWorkerRequest, DocxWorkerResponse } from '../types/office'
import { getOfficeErrorMessage } from '../utils/office'

const workerScope = self as unknown as DedicatedWorkerGlobalScope

function post(message: DocxWorkerResponse): void {
  workerScope.postMessage(message)
}

function countWarnings(messages: { type: string }[] | undefined): number {
  return (messages ?? []).filter((item) => item.type === 'warning').length
}

async function convertDocx(data: ArrayBuffer, target: DocxWorkerRequest['target']) {
  if (target === 'txt') {
    const result = await mammoth.extractRawText({ arrayBuffer: data })
    const text = result.value.trimEnd()
    if (!text.trim()) throw new Error('文档中没有可提取的文字内容')
    return { content: `${text}\n`, warnings: countWarnings(result.messages) }
  }

  const result = await mammoth.convertToHtml({ arrayBuffer: data })
  const html = result.value
  const hasVisibleContent = html.replace(/<[^>]*>/g, '').trim().length > 0
  const hasMediaOrRule = /<(?:img|table|hr)\b/i.test(html)
  if (!html.trim() || (!hasVisibleContent && !hasMediaOrRule)) {
    throw new Error('文档中没有可转换的内容')
  }
  return { content: html, warnings: countWarnings(result.messages) }
}

workerScope.onmessage = async (event: MessageEvent<DocxWorkerRequest>) => {
  const { data, target } = event.data
  try {
    post({ type: 'progress', progress: 12 })
    const result = await convertDocx(data, target)
    post({ type: 'progress', progress: 88 })
    post({ type: 'result', content: result.content, warnings: result.warnings })
  } catch (error) {
    post({
      type: 'error',
      message: getOfficeErrorMessage(error, 'DOCX 解析失败，请重试', 'docx'),
    })
  }
}