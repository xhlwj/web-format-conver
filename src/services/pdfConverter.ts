import type {
  PdfConversionResult,
  PdfImagePayload,
  PdfToolOptions,
  PdfWorkerRequest,
  PdfWorkerResponse,
} from '../types/pdf'
import { getFileBaseName } from '../utils/file'
import {
  PDF_IMAGE_MIME,
  getImagesPdfOutputName,
  getMergedPdfOutputName,
} from '../utils/pdf'
import { buildZipBlob } from '../utils/zip'
import { prepareImageForPdf } from './imageConverter'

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

  const blob = await buildZipBlob(result.files.map((output) => ({
    name: output.name,
    blob: new Blob([output.data], { type: 'application/pdf' }),
  })))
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
  const data = await file.arrayBuffer()
  const baseName = getFileBaseName(file.name)
  // 页面渲染、画面编码全部交给 PDF Worker，主线程只做打包与展示
  const result = await runPdfWorker(
    {
      type: 'pdf-to-images',
      data,
      baseName,
      imageFormat: options.imageFormat,
      scale: options.scale,
    },
    (progress) => onProgress(5 + Math.round(progress * 0.9)),
    [data],
  )
  onProgress(96)

  const mime = PDF_IMAGE_MIME[options.imageFormat]
  const pages = result.files
  const previewBlob = new Blob([pages[0].data], { type: mime })

  if (pages.length === 1) {
    return {
      blob: previewBlob,
      outputName: pages[0].name,
      previewBlob,
      note: result.note,
      icon: 'lucide:image',
    }
  }

  const blob = await buildZipBlob(pages.map((page) => ({
    name: page.name,
    blob: new Blob([page.data], { type: mime }),
  })))
  return {
    blob,
    outputName: result.outputName,
    previewBlob,
    note: result.note,
    icon: 'lucide:file-archive',
  }
}