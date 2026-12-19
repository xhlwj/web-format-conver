import JSZip from 'jszip'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type {
  PdfConversionResult,
  PdfImagePayload,
  PdfToolOptions,
  PdfWorkerRequest,
  PdfWorkerResponse,
} from '../types/pdf'
import {
  PDF_IMAGE_EXTENSION,
  PDF_IMAGE_MIME,
  getFileBaseName,
  getImagesPdfOutputName,
  getMergedPdfOutputName,
  getPdfErrorMessage,
} from '../utils/pdf'
import { convertImage } from './imageConverter'

function runPdfWorker(
  request: PdfWorkerRequest,
  onProgress: (progress: number) => void,
  transfer: Transferable[] = [],
): Promise<Extract<PdfWorkerResponse, { type: 'result' }>> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), {
      type: 'module',
    })
    const cleanup = () => worker.terminate()

    worker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      const message = event.data
      if (message.type === 'progress') {
        onProgress(message.progress)
        return
      }
      cleanup()
      if (message.type === 'error') reject(new Error(message.message))
      else resolve(message)
    }

    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || 'PDF 处理 Worker 运行失败'))
    }

    worker.onmessageerror = () => {
      cleanup()
      reject(new Error('无法读取 PDF 处理结果'))
    }

    worker.postMessage(request, transfer)
  })
}

async function decodeImageBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    try {
      // TIFF / HEIC / SVG 等浏览器无法直接解码的格式，复用图片工具的 Worker 转成 PNG 再处理。
      const converted = await convertImage(
        file,
        { operation: 'convert', targetFormat: 'png', compressionMode: 'lossless', quality: 100 },
        () => {},
      )
      return await createImageBitmap(converted.blob)
    } catch {
      throw new Error(`无法读取图片「${file.name}」，请确认图片完整，或先在图片工具中转换后再试`)
    }
  }
}

/** 将任意受支持图片解码并铺白底转成 JPEG 字节，供 pdf-lib 嵌入。 */
async function prepareImageForPdf(file: File): Promise<PdfImagePayload> {
  const bitmap = await decodeImageBitmap(file)
  try {
    const ratio = Math.min(1, 8192 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * ratio))
    const height = Math.max(1, Math.round(bitmap.height * ratio))
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前浏览器无法创建画布，请更换浏览器后重试')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    return { data: await blob.arrayBuffer(), width, height }
  } finally {
    bitmap.close()
  }
}

function getUniqueName(fileName: string, usedNames: Set<string>): string {
  if (!usedNames.has(fileName)) {
    usedNames.add(fileName)
    return fileName
  }
  const dotIndex = fileName.lastIndexOf('.')
  const base = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName
  const extension = dotIndex > 0 ? fileName.slice(dotIndex) : ''
  let counter = 2
  let candidate = `${base} (${counter})${extension}`
  while (usedNames.has(candidate)) {
    counter += 1
    candidate = `${base} (${counter})${extension}`
  }
  usedNames.add(candidate)
  return candidate
}

async function zipEntries(entries: { name: string; blob: Blob }[]): Promise<Blob> {
  const zip = new JSZip()
  const usedNames = new Set<string>()
  for (const entry of entries) {
    zip.file(getUniqueName(entry.name, usedNames), entry.blob)
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('导出图片失败，请降低清晰度或更换浏览器后重试'))
      },
      mime,
      mime === 'image/png' ? undefined : 0.92,
    )
  })
}

export async function convertImagesToPdf(
  files: File[],
  options: PdfToolOptions,
  onProgress: (progress: number) => void,
): Promise<PdfConversionResult> {
  if (files.length === 0) throw new Error('请先添加需要生成 PDF 的图片')
  onProgress(2)

  const images: PdfImagePayload[] = []
  for (let index = 0; index < files.length; index += 1) {
    const payload = await prepareImageForPdf(files[index])
    images.push(payload)
    onProgress(4 + Math.round(((index + 1) / files.length) * 38))
  }

  const outputName = getImagesPdfOutputName(files)
  const result = await runPdfWorker(
    {
      type: 'images-to-pdf',
      images,
      pageSize: options.pageSize,
      margin: options.margin,
      outputName,
    },
    (progress) => onProgress(42 + Math.round(progress * 0.58)),
    images.map((image) => image.data),
  )

  return {
    blob: new Blob([result.files[0].data], { type: 'application/pdf' }),
    outputName: result.outputName,
    note: result.note,
    icon: 'lucide:file-text',
  }
}

export async function mergePdfs(
  files: File[],
  onProgress: (progress: number) => void,
): Promise<PdfConversionResult> {
  if (files.length === 0) throw new Error('请先添加需要合并的 PDF')
  onProgress(3)

  const payloads: { name: string; data: ArrayBuffer }[] = []
  for (let index = 0; index < files.length; index += 1) {
    payloads.push({ name: files[index].name, data: await files[index].arrayBuffer() })
    onProgress(3 + Math.round(((index + 1) / files.length) * 9))
  }

  const outputName = getMergedPdfOutputName(files)
  const result = await runPdfWorker(
    { type: 'merge', files: payloads, outputName },
    (progress) => onProgress(12 + Math.round(progress * 0.88)),
    payloads.map((payload) => payload.data),
  )

  return {
    blob: new Blob([result.files[0].data], { type: 'application/pdf' }),
    outputName: result.outputName,
    note: result.note,
    icon: 'lucide:file-text',
  }
}

export async function splitPdf(
  file: File,
  options: PdfToolOptions,
  onProgress: (progress: number) => void,
): Promise<PdfConversionResult> {
  onProgress(3)
  const data = await file.arrayBuffer()
  const baseName = getFileBaseName(file.name)
  const result = await runPdfWorker(
    {
      type: 'split',
      data,
      baseName,
      splitMode: options.splitMode,
      splitEvery: options.splitEvery,
      splitRanges: options.splitRanges,
    },
    (progress) => onProgress(8 + Math.round(progress * 0.92)),
    [data],
  )

  if (result.files.length === 1) {
    return {
      blob: new Blob([result.files[0].data], { type: 'application/pdf' }),
      outputName: result.files[0].name,
      note: result.note,
      icon: 'lucide:file-text',
    }
  }

  const blob = await zipEntries(
    result.files.map((output) => ({
      name: output.name,
      blob: new Blob([output.data], { type: 'application/pdf' }),
    })),
  )
  return {
    blob,
    outputName: result.outputName,
    note: result.note,
    icon: 'lucide:file-archive',
  }
}

export async function pdfToImages(
  file: File,
  options: PdfToolOptions,
  onProgress: (progress: number) => void,
): Promise<PdfConversionResult> {
  onProgress(2)
  const pdfjs = await import('pdfjs-dist')
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  }

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let doc: Awaited<typeof loadingTask.promise> | undefined
  try {
    doc = await loadingTask.promise
    const totalPages = doc.numPages
    if (totalPages < 1) throw new Error('PDF 中没有可导出的页面')

    const baseName = getFileBaseName(file.name)
    const mime = PDF_IMAGE_MIME[options.imageFormat]
    const extension = PDF_IMAGE_EXTENSION[options.imageFormat]
    const pages: { name: string; blob: Blob }[] = []

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const baseViewport = page.getViewport({ scale: 1 })
      let scale = options.scale
      // 避免超大页面在高清晰度下突破 Canvas 面积限制导致导出失败。
      const area = baseViewport.width * scale * baseViewport.height * scale
      const areaLimit = 36_000_000
      if (area > areaLimit) scale *= Math.sqrt(areaLimit / area)
      const longestSide = Math.max(baseViewport.width, baseViewport.height) * scale
      const sideLimit = 10000
      if (longestSide > sideLimit) scale *= sideLimit / longestSide

      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('当前浏览器无法创建画布，请更换浏览器后重试')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)

      try {
        await page.render({ canvasContext: context, viewport }).promise
        pages.push({ name: `${baseName}-p${pageNumber}.${extension}`, blob: await canvasToBlob(canvas, mime) })
      } finally {
        page.cleanup()
        canvas.width = 0
        canvas.height = 0
      }
      onProgress(5 + Math.round((pageNumber / totalPages) * 88))
    }

    onProgress(96)
    if (pages.length === 1) {
      return {
        blob: pages[0].blob,
        outputName: pages[0].name,
        previewBlob: pages[0].blob,
        note: '共 1 页',
        icon: 'lucide:image',
      }
    }

    const blob = await zipEntries(pages)
    return {
      blob,
      outputName: `${baseName}-images.zip`,
      previewBlob: pages[0].blob,
      note: `${pages.length} 张图片 · ZIP`,
      icon: 'lucide:file-archive',
    }
  } catch (error) {
    throw new Error(getPdfErrorMessage(error, 'PDF 导出图片失败，请重试'))
  } finally {
    if (doc) await doc.destroy().catch(() => {})
    else await loadingTask.destroy().catch(() => {})
  }
}