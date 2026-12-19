import type {
  ImageConversionOptions,
  ImageWorkerRequest,
  ImageWorkerResponse,
} from '../types/converter'
import { getImageFormat } from '../utils/file'
import { rasterizeSvgFile } from '../utils/svg'

export interface ConversionResult {
  blob: Blob
  outputName: string
  losslessGuaranteed: boolean
}

function runWorker(
  file: File,
  options: ImageConversionOptions,
  onProgress: (progress: number) => void,
): Promise<ConversionResult> {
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
      } else {
        resolve({
          blob: message.blob,
          outputName: message.outputName,
          losslessGuaranteed: message.losslessGuaranteed,
        })
      }
    }

    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || '图片处理 Worker 运行失败'))
    }

    worker.onmessageerror = () => {
      cleanup()
      reject(new Error('无法读取图片处理结果'))
    }

    const request: ImageWorkerRequest = { file, options }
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
  if (sourceFormat === 'svg') {
    if (options.operation === 'compress') {
      throw new Error('SVG 为矢量图，暂不支持直接压缩，请切换到「格式转换」导出为位图')
    }
    onProgress(4)
    const rasterized = await rasterizeSvgFile(file)
    return runWorker(rasterized, options, onProgress)
  }

  return runWorker(file, options, onProgress)
}