import type {
  DocxWorkerRequest,
  DocxWorkerResponse,
  OfficeConversionResult,
  OfficeTableWorkerRequest,
  OfficeTableWorkerResponse,
  OfficeTaskOptions,
} from '../types/office'
import {
  OFFICE_DOCX_TARGET_META,
  buildDocxHtmlDocument,
  getOfficeOutputName,
  getSameFormatMessage,
  getTableSourceFormat,
  getWordSourceFormat,
  isSupportedDocxFile,
} from '../utils/office'
import { getFileBaseName } from '../utils/pdf'

type WorkerReply = { type: 'progress'; progress: number } | { type: 'result' } | { type: 'error'; message: string }

function runOfficeWorker<TResult>(
  worker: Worker,
  request: unknown,
  onProgress: (progress: number) => void,
  transfer: Transferable[],
  label: string,
): Promise<TResult> {
  return new Promise((resolve, reject) => {
    const cleanup = () => worker.terminate()

    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const message = event.data
      if (message.type === 'progress') {
        onProgress(message.progress)
        return
      }
      cleanup()
      if (message.type === 'error') reject(new Error(message.message))
      else resolve(message as unknown as TResult)
    }

    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || `${label} Worker 运行失败`))
    }

    worker.onmessageerror = () => {
      cleanup()
      reject(new Error(`无法读取${label}处理结果`))
    }

    worker.postMessage(request, transfer)
  })
}

export async function convertTable(
  file: File,
  options: OfficeTaskOptions,
  onProgress: (progress: number) => void,
): Promise<OfficeConversionResult> {
  const sourceFormat = getTableSourceFormat(file)
  if (!sourceFormat) throw new Error('仅支持 XLSX、XLS、CSV、JSON 表格文件')
  const target = options.tableFormat
  if (sourceFormat === target) throw new Error(getSameFormatMessage(sourceFormat, target))

  onProgress(4)
  const data = await file.arrayBuffer()
  if (data.byteLength === 0) throw new Error('文件内容为空，无法转换')

  const worker = new Worker(new URL('../workers/officeTable.worker.ts', import.meta.url), {
    type: 'module',
  })
  const request: OfficeTableWorkerRequest = {
    data,
    sourceName: file.name,
    sourceFormat,
    target,
  }
  const result = await runOfficeWorker<Extract<OfficeTableWorkerResponse, { type: 'result' }>>(
    worker,
    request,
    (progress) => onProgress(6 + Math.round(progress * 0.94)),
    [data],
    '表格转换',
  )

  return {
    blob: new Blob([result.data], { type: result.mime }),
    outputName: result.outputName,
    note: result.note,
    icon: result.icon,
  }
}

export async function convertDocx(
  file: File,
  options: OfficeTaskOptions,
  onProgress: (progress: number) => void,
): Promise<OfficeConversionResult> {
  if (!isSupportedDocxFile(file)) throw new Error('仅支持 DOCX 或旧版 DOC 格式的 Word 文档')
  const sourceFormat = getWordSourceFormat(file)
  if (!sourceFormat) throw new Error('仅支持 DOCX 或旧版 DOC 格式的 Word 文档')

  onProgress(4)
  const data = await file.arrayBuffer()
  if (data.byteLength === 0) throw new Error('文件内容为空，无法转换')

  const target = options.docxFormat
  const worker = new Worker(new URL('../workers/docx.worker.ts', import.meta.url), {
    type: 'module',
  })
  const request: DocxWorkerRequest = {
    data,
    target,
    sourceName: file.name,
    sourceFormat,
  }
  const result = await runOfficeWorker<Extract<DocxWorkerResponse, { type: 'result' }>>(
    worker,
    request,
    (progress) => onProgress(6 + Math.round(progress * 0.94)),
    [data],
    'Word 文档解析',
  )

  const meta = OFFICE_DOCX_TARGET_META[target]
  const content = target === 'html'
    ? buildDocxHtmlDocument(getFileBaseName(file.name), result.content)
    : result.content

  let note: string
  if (result.sourceFormat === 'doc') {
    note = target === 'markdown'
      ? '旧版 DOC · Markdown'
      : target === 'html'
        ? '旧版 DOC · 已提取正文'
        : '旧版 DOC · 纯文本'
  } else {
    note = result.warnings > 0
      ? '已简化部分版式'
      : target === 'html'
        ? 'HTML 文档'
        : target === 'markdown'
          ? 'Markdown 文档'
          : 'TXT 文本'
  }

  return {
    blob: new Blob([content], { type: meta.mime }),
    outputName: getOfficeOutputName(file.name, meta.extension),
    note,
    icon: meta.icon,
  }
}