/// <reference lib="webworker" />

import { PDFDocument } from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type {
  PdfImagePayload,
  PdfOutputFile,
  PdfPageSize,
  PdfImageMargin,
  PdfImageOutputFormat,
  PdfRenderScale,
  PdfWorkerRequest,
  PdfWorkerResponse,
} from '../types/pdf'
import { toArrayBuffer } from '../utils/binary'
import { getRawErrorMessage } from '../utils/error'
import {
  PDF_IMAGE_EXTENSION,
  PDF_IMAGE_MIME,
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

/** PDF 转图片：在 Worker 内用 pdf.js + OffscreenCanvas 渲染并编码，避免阻塞主线程。 */
async function handlePdfToImages(
  data: ArrayBuffer,
  baseName: string,
  imageFormat: PdfImageOutputFormat,
  scale: PdfRenderScale,
): Promise<WorkerSuccess> {
  const pdfjs = await import('pdfjs-dist')
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  }

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) })
  let doc: Awaited<typeof loadingTask.promise> | undefined
  try {
    doc = await loadingTask.promise
    const totalPages = doc.numPages
    if (totalPages < 1) throw new Error('PDF 中没有可导出的页面')

    const mime = PDF_IMAGE_MIME[imageFormat]
    const extension = PDF_IMAGE_EXTENSION[imageFormat]
    const outputs: PdfOutputFile[] = []

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const baseViewport = page.getViewport({ scale: 1 })
      let pageScale = scale
      // 避免超大页面在高清晰度下突破 Canvas 面积限制导致导出失败。
      const area = baseViewport.width * pageScale * baseViewport.height * pageScale
      const areaLimit = 36_000_000
      if (area > areaLimit) pageScale *= Math.sqrt(areaLimit / area)
      const longestSide = Math.max(baseViewport.width, baseViewport.height) * pageScale
      const sideLimit = 10000
      if (longestSide > sideLimit) pageScale *= sideLimit / longestSide

      const viewport = page.getViewport({ scale: pageScale })
      const canvas = new OffscreenCanvas(
        Math.max(1, Math.floor(viewport.width)),
        Math.max(1, Math.floor(viewport.height)),
      )
      const context = canvas.getContext('2d')
      if (!context) throw new Error('当前浏览器无法创建画布，请更换浏览器后重试')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)

      try {
        await page.render({
          // pdf.js 的类型声明面向主线程 CanvasRenderingContext2D，运行时两者接口一致
          canvasContext: context as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise
        const blob = await canvas.convertToBlob({
          type: mime,
          ...(imageFormat === 'png' ? {} : { quality: 0.92 }),
        })
        if (blob.type !== mime) {
          throw new Error(`当前浏览器无法输出 ${imageFormat.toUpperCase()} 图片`)
        }
        outputs.push({
          name: `${baseName}-p${pageNumber}.${extension}`,
          data: await blob.arrayBuffer(),
        })
      } finally {
        page.cleanup()
      }
      reportProgress(Math.round((pageNumber / totalPages) * 100))
    }

    const outputName = outputs.length === 1 ? outputs[0].name : `${baseName}-images.zip`
    return {
      response: {
        type: 'result',
        outputName,
        files: outputs,
        pageCount: totalPages,
        note: outputs.length === 1 ? '共 1 页' : `${outputs.length} 张图片 · ZIP`,
      },
      transfer: outputs.map((file) => file.data),
    }
  } finally {
    if (doc) await doc.destroy().catch(() => {})
    else await loadingTask.destroy().catch(() => {})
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
    } else if (request.type === 'pdf-to-images') {
      result = await handlePdfToImages(request.data, request.baseName, request.imageFormat, request.scale)
    } else {
      result = await handleSplit(request.data, request.baseName, request.splitMode, request.splitEvery, request.splitRanges)
    }
    workerScope.postMessage(result.response, result.transfer)
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: getRawErrorMessage(error) || 'PDF 处理失败，请重试',
    } satisfies PdfWorkerResponse)
  }
}