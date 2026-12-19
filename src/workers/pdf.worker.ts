/// <reference lib="webworker" />

import { PDFDocument } from 'pdf-lib'
import type {
  PdfImagePayload,
  PdfOutputFile,
  PdfPageSize,
  PdfImageMargin,
  PdfWorkerRequest,
  PdfWorkerResponse,
} from '../types/pdf'
import {
  buildSplitFileNames,
  computeImagePageLayout,
  getPdfErrorMessage,
  planSplitRanges,
} from '../utils/pdf'

const workerScope = self as unknown as DedicatedWorkerGlobalScope

interface WorkerSuccess {
  response: Extract<PdfWorkerResponse, { type: 'result' }>
  transfer: Transferable[]
}

function reportProgress(progress: number): void {
  workerScope.postMessage({ type: 'progress', progress } satisfies PdfWorkerResponse)
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

async function handleImagesToPdf(
  images: PdfImagePayload[],
  pageSize: PdfPageSize,
  margin: PdfImageMargin,
  outputName: string,
): Promise<WorkerSuccess> {
  if (images.length === 0) throw new Error('请先添加需要生成 PDF 的图片')
  const doc = await PDFDocument.create()

  for (let index = 0; index < images.length; index += 1) {
    const image = images[index]
    let embedded
    try {
      embedded = await doc.embedJpg(new Uint8Array(image.data))
    } catch {
      throw new Error(`第 ${index + 1} 张图片无法嵌入 PDF，图片数据可能已损坏`)
    }
    const layout = computeImagePageLayout(image.width, image.height, pageSize, margin)
    const page = doc.addPage([layout.pageWidth, layout.pageHeight])
    page.drawImage(embedded, {
      x: layout.x,
      y: layout.y,
      width: layout.width,
      height: layout.height,
    })
    reportProgress(Math.round(((index + 1) / images.length) * 92))
  }

  const bytes = await doc.save()
  const data = toArrayBuffer(bytes)
  return {
    response: {
      type: 'result',
      outputName,
      files: [{ name: outputName, data }],
      pageCount: images.length,
      note: `共 ${images.length} 页`,
    },
    transfer: [data],
  }
}

async function handleMerge(
  files: { name: string; data: ArrayBuffer }[],
  outputName: string,
): Promise<WorkerSuccess> {
  if (files.length === 0) throw new Error('请先添加需要合并的 PDF')
  const merged = await PDFDocument.create()
  let pageCount = 0

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]
    let source: PDFDocument
    try {
      source = await PDFDocument.load(new Uint8Array(file.data))
    } catch (error) {
      throw new Error(`无法读取「${file.name}」：${getPdfErrorMessage(error)}`)
    }
    const pages = await merged.copyPages(source, source.getPageIndices())
    for (const page of pages) merged.addPage(page)
    pageCount += pages.length
    reportProgress(Math.round(((index + 1) / files.length) * 90))
  }

  if (pageCount === 0) throw new Error('所选 PDF 中没有可合并的页面')
  const bytes = await merged.save()
  const data = toArrayBuffer(bytes)
  return {
    response: {
      type: 'result',
      outputName,
      files: [{ name: outputName, data }],
      pageCount,
      note: `合并 ${files.length} 个 · 共 ${pageCount} 页`,
    },
    transfer: [data],
  }
}

async function handleSplit(
  data: ArrayBuffer,
  baseName: string,
  splitMode: 'each' | 'every' | 'ranges',
  splitEvery: number,
  splitRanges: string,
): Promise<WorkerSuccess> {
  let source: PDFDocument
  try {
    source = await PDFDocument.load(new Uint8Array(data))
  } catch (error) {
    throw new Error(getPdfErrorMessage(error, '无法解析该 PDF，请确认文件完整且未加密'))
  }

  const totalPages = source.getPageCount()
  const ranges = planSplitRanges(splitMode, totalPages, splitEvery, splitRanges)
  const names = buildSplitFileNames(baseName, ranges)
  const outputs: PdfOutputFile[] = []

  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index]
    const part = await PDFDocument.create()
    const pageIndices: number[] = []
    for (let page = range.start; page <= range.end; page += 1) pageIndices.push(page - 1)
    const copied = await part.copyPages(source, pageIndices)
    for (const page of copied) part.addPage(page)
    const bytes = await part.save()
    outputs.push({ name: names[index], data: toArrayBuffer(bytes) })
    reportProgress(Math.round(((index + 1) / ranges.length) * 92))
  }

  const outputName = outputs.length === 1 ? outputs[0].name : `${baseName}-split.zip`
  return {
    response: {
      type: 'result',
      outputName,
      files: outputs,
      pageCount: totalPages,
      note: `共 ${totalPages} 页 · 拆分为 ${outputs.length} 个 PDF`,
    },
    transfer: outputs.map((file) => file.data),
  }
}

workerScope.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  try {
    const request = event.data
    let result: WorkerSuccess
    if (request.type === 'images-to-pdf') {
      result = await handleImagesToPdf(request.images, request.pageSize, request.margin, request.outputName)
    } else if (request.type === 'merge') {
      result = await handleMerge(request.files, request.outputName)
    } else {
      result = await handleSplit(request.data, request.baseName, request.splitMode, request.splitEvery, request.splitRanges)
    }
    workerScope.postMessage(result.response, result.transfer)
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: getPdfErrorMessage(error),
    } satisfies PdfWorkerResponse)
  }
}