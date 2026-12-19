import type {
  ImageConversionOptions,
  ImageWorkerMessage,
  ImageWorkerResponse,
  PdfImagePreparationResult,
} from '../types/converter'
import type { PdfImagePayload } from '../types/pdf'
import { getRawErrorMessage } from '../utils/error'
import { getImageFormat } from '../utils/file'
import { rasterizeSvgFile } from '../utils/svg'

export interface ConversionResult {
  blob: Blob
  outputName: string
  losslessGuaranteed: boolean
}

type WorkerResultMessage = Exclude<ImageWorkerResponse, { type: 'progress' } | { type: 'error' }>

/** 统一的图片 Worker 调用入口：按任务创建实例，结束或异常后立即终止。 */
function runImageWorker<T extends WorkerResultMessage>(
  request: ImageWorkerMessage,
  onProgress: (progress: number) => void,
  pickResult: (message: WorkerResultMessage) => T | undefined,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/image.worker.ts', import.meta.url), {
      type: 'module',
    })

    const cleanup = () => worker.terminate()

    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const message = event.data
      if (message.type === 'progress') {
        onProgress(message.progress)
        return
      }

      cleanup()
      if (message.type === 'error') {
        reject(new Error(message.message))
        return
      }
      const picked = pickResult(message)
      if (!picked) {
        reject(new Error('无法读取图片处理结果'))
        return
      }
      resolve(picked)
    }

    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || '图片处理 Worker 运行失败'))
    }

    worker.onmessageerror = () => {
      cleanup()
      reject(new Error('无法读取图片处理结果'))
    }

    worker.postMessage(request)
  })
}

export async function convertImage(
  file: File,
  options: ImageConversionOptions,
  onProgress: (progress: number) => void,
): Promise<ConversionResult> {
  const sourceFormat = getImageFormat(file)

  // SVG 需要先在主线程按矢量尺寸栅格化，再交给 Worker 完成后续编码。
  let workerFile = file
  if (sourceFormat === 'svg') {
    if (options.operation === 'compress') {
      throw new Error('SVG 为矢量图，暂不支持直接压缩，请切换到「格式转换」导出为位图')
    }
    onProgress(4)
    workerFile = await rasterizeSvgFile(file)
  }

  const message = await runImageWorker(
    { type: 'convert', file: workerFile, options },
    onProgress,
    (result) => (result.type === 'result' ? result : undefined),
  )
  return {
    blob: message.blob,
    outputName: message.outputName,
    losslessGuaranteed: message.losslessGuaranteed,
  }
}

/** 图片转 PDF 预处理：解码、缩放与 JPEG 编码都在图片 Worker 内完成，主线程只负责调度。 */
export async function prepareImageForPdf(file: File): Promise<PdfImagePayload> {
  try {
    // SVG 与格式转换一致：先在主线程栅格化为 PNG，再交给 Worker 预处理
    const workerFile = getImageFormat(file) === 'svg' ? await rasterizeSvgFile(file) : file
    const message: PdfImagePreparationResult = await runImageWorker(
      { type: 'prepare-pdf-image', file: workerFile },
      () => {},
      (result) => (result.type === 'pdf-image' ? result : undefined),
    )
    return { data: message.data, width: message.width, height: message.height }
  } catch (error) {
    const raw = getRawErrorMessage(error)
    if (raw.includes('OffscreenCanvas') || raw.includes('画布')) throw new Error(raw)
    throw new Error(`无法读取图片「${file.name}」${raw ? `：${raw}` : '，请确认图片完整，或先在图片工具中转换后再试'}`)
  }
}