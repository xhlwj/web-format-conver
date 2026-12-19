/// <reference lib="webworker" />

import type {
  ImageConversionOptions,
  ImageFormat,
  ImageWorkerMessage,
  ImageWorkerResponse,
} from '../types/converter'
import { getRawErrorMessage } from '../utils/error'
import { getFormatLabel, getFormatMime, getImageFormat, getOutputName, isExportFormat } from '../utils/file'
import { stripJpegMetadata } from '../utils/jpeg'
import { encodeBmp } from '../utils/bmp'
import { buildIcoFromPng, parseIco, ICO_MAX_SIZE } from '../utils/ico'
import { encodeGifFrame, isAnimatedGif } from '../utils/gif'
import UTIF from 'utif'

const workerScope = self as unknown as DedicatedWorkerGlobalScope

/** 这些输出格式不含透明通道（或编码器只按 RGB 处理），先把透明区域合成到白底。 */
const WHITE_BACKGROUND_FORMATS = new Set<ImageFormat>(['jpeg', 'gif', 'bmp'])

type DecodedImage =
  | { kind: 'bitmap'; bitmap: ImageBitmap }
  | { kind: 'rgba'; width: number; height: number; rgba: Uint8ClampedArray }

const PDF_IMAGE_MAX_SIDE = 8192
const PDF_IMAGE_JPEG_QUALITY = 0.92

function postMessage(message: ImageWorkerResponse, transfer: Transferable[] = []): void {
  workerScope.postMessage(message, transfer)
}

function reportProgress(progress: number): void {
  postMessage({ type: 'progress', progress })
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function toImageDataRgba(source: Uint8Array | Uint8ClampedArray): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(source.length)
  pixels.set(source)
  return pixels
}

async function decodeTiff(file: File): Promise<DecodedImage> {
  try {
    const buffer = await file.arrayBuffer()
    const ifds = UTIF.decode(buffer)
    if (!ifds.length) throw new Error('empty tiff')
    // 选取面积最大的一页，避免取到内嵌缩略图。
    const ifd = ifds.reduce((best, current) => {
      const bestArea = (best.width || 0) * (best.height || 0)
      const currentArea = (current.width || 0) * (current.height || 0)
      return currentArea > bestArea ? current : best
    }, ifds[0])
    UTIF.decodeImage(buffer, ifd)
    const rgba = UTIF.toRGBA8(ifd)
    if (!ifd.width || !ifd.height || rgba.length < ifd.width * ifd.height * 4) throw new Error('invalid tiff')
    return { kind: 'rgba', width: ifd.width, height: ifd.height, rgba: toImageDataRgba(rgba) }
  } catch {
    throw new Error('无法解码该 TIFF 文件：文件可能已损坏，或使用了不受支持的 TIFF 编码')
  }
}

async function decodeIco(file: File): Promise<DecodedImage> {
  const parsed = parseIco(await file.arrayBuffer())
  try {
    if (parsed?.kind === 'png') {
      const bitmap = await createImageBitmap(new Blob([parsed.data], { type: 'image/png' }))
      return { kind: 'bitmap', bitmap }
    }
    if (parsed?.kind === 'rgba') {
      return { kind: 'rgba', width: parsed.width, height: parsed.height, rgba: parsed.rgba }
    }
  } catch {
    // 继续尝试浏览器原生解码
  }
  try {
    return { kind: 'bitmap', bitmap: await createImageBitmap(file) }
  } catch {
    throw new Error('无法解码该 ICO 文件：文件可能已损坏，或包含了不受支持的图标编码')
  }
}

async function decodeAvif(file: File): Promise<DecodedImage> {
  try {
    return { kind: 'bitmap', bitmap: await createImageBitmap(file) }
  } catch {
    // 浏览器无法原生解码时，使用 WASM 解码器兜底。
    try {
      const { decode } = await import('@jsquash/avif')
      const imageData = await decode(await file.arrayBuffer())
      if (!imageData) throw new Error('empty avif')
      return {
        kind: 'rgba',
        width: imageData.width,
        height: imageData.height,
        rgba: toImageDataRgba(imageData.data),
      }
    } catch {
      throw new Error('无法解码 AVIF 图片：文件可能已损坏，或当前浏览器不支持 AVIF')
    }
  }
}

async function decodeHeic(file: File): Promise<DecodedImage> {
  try {
    return { kind: 'bitmap', bitmap: await createImageBitmap(file) }
  } catch {
    // Chrome / Edge / Firefox 不支持原生 HEIC，使用 heic-to（libheif WASM）按需解码。
    try {
      const { heicTo } = await import('heic-to')
      const bitmap = await heicTo({ blob: file, type: 'bitmap' })
      return { kind: 'bitmap', bitmap }
    } catch {
      throw new Error('无法解码 HEIC / HEIF 图片：文件可能已损坏，或编码方式不受支持')
    }
  }
}

async function decodeNative(file: File, format: ImageFormat): Promise<DecodedImage> {
  try {
    return { kind: 'bitmap', bitmap: await createImageBitmap(file) }
  } catch {
    throw new Error(`无法解码该 ${getFormatLabel(format)} 图片：文件可能已损坏，或当前浏览器不支持该格式`)
  }
}

async function decodeImage(file: File, format: ImageFormat): Promise<DecodedImage> {
  switch (format) {
    case 'tiff':
      return decodeTiff(file)
    case 'ico':
      return decodeIco(file)
    case 'avif':
      return decodeAvif(file)
    case 'heic':
      return decodeHeic(file)
    default:
      return decodeNative(file, format)
  }
}

async function encodeAvif(
  context: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  options: ImageConversionOptions,
): Promise<Blob> {
  const { encode } = await import('@jsquash/avif')
  const imageData = context.getImageData(0, 0, width, height)
  const isCompress = options.operation === 'compress'
  const isLossy = isCompress && options.compressionMode === 'lossy'
  const isLossless = isCompress && options.compressionMode === 'lossless'

  const encodeOptions = isLossless
    ? { lossless: true, speed: 6 }
    : isLossy
      ? { quality: clamp(options.quality, 1, 100), speed: 6, subsample: 1 }
      : { quality: 88, speed: 6, subsample: 1 }

  const buffer = await encode(imageData, encodeOptions)
  return new Blob([buffer], { type: getFormatMime('avif') })
}

async function encodeIco(canvas: OffscreenCanvas, width: number, height: number): Promise<{ blob: Blob; scaled: boolean }> {
  const longest = Math.max(width, height)
  const scaled = longest > ICO_MAX_SIZE
  const targetWidth = scaled ? Math.max(1, Math.round((width * ICO_MAX_SIZE) / longest)) : width
  const targetHeight = scaled ? Math.max(1, Math.round((height * ICO_MAX_SIZE) / longest)) : height

  let pngBlob: Blob
  if (!scaled) {
    pngBlob = await canvas.convertToBlob({ type: 'image/png' })
  } else {
    const resized = new OffscreenCanvas(targetWidth, targetHeight)
    const resizedContext = resized.getContext('2d')
    if (!resizedContext) throw new Error('无法创建图标缩放画布')
    resizedContext.imageSmoothingEnabled = true
    resizedContext.imageSmoothingQuality = 'high'
    resizedContext.drawImage(canvas, 0, 0, targetWidth, targetHeight)
    pngBlob = await resized.convertToBlob({ type: 'image/png' })
  }

  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
  return { blob: buildIcoFromPng(pngBytes, targetWidth, targetHeight), scaled }
}

/** 图片转 PDF 预处理：在 Worker 内完成解码、等比缩放、铺白底并编码为 JPEG。 */
async function handlePreparePdfImage(file: File): Promise<void> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('当前浏览器不支持 OffscreenCanvas，请使用最新版 Chrome、Edge 或 Firefox')
  }
  const sourceFormat = getImageFormat(file)
  if (!sourceFormat) throw new Error('不支持的图片格式')

  reportProgress(10)
  const decoded = await decodeImage(file, sourceFormat)
  try {
    const sourceWidth = decoded.kind === 'bitmap' ? decoded.bitmap.width : decoded.width
    const sourceHeight = decoded.kind === 'bitmap' ? decoded.bitmap.height : decoded.height
    if (!sourceWidth || !sourceHeight) throw new Error('图片尺寸无效，无法处理')

    // 先在原始尺寸画布上统一位图与 RGBA 数据，再缩放到目标尺寸
    const sourceCanvas = new OffscreenCanvas(sourceWidth, sourceHeight)
    const sourceContext = sourceCanvas.getContext('2d')
    if (!sourceContext) throw new Error('无法创建图片处理画布')
    if (decoded.kind === 'bitmap') {
      sourceContext.drawImage(decoded.bitmap, 0, 0)
    } else {
      sourceContext.putImageData(new ImageData(decoded.rgba, sourceWidth, sourceHeight), 0, 0)
    }
    reportProgress(40)

    const ratio = Math.min(1, PDF_IMAGE_MAX_SIDE / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(1, Math.round(sourceWidth * ratio))
    const height = Math.max(1, Math.round(sourceHeight * ratio))
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前浏览器无法创建画布，请更换浏览器后重试')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(sourceCanvas, 0, 0, width, height)
    reportProgress(70)

    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: PDF_IMAGE_JPEG_QUALITY })
    if (blob.type !== 'image/jpeg') {
      throw new Error('当前浏览器无法输出 JPEG 图片，请更换浏览器后重试')
    }
    const data = await blob.arrayBuffer()
    postMessage({ type: 'pdf-image', data, width, height }, [data])
  } finally {
    if (decoded.kind === 'bitmap') decoded.bitmap.close()
  }
}

async function handleConvert(file: File, options: ImageConversionOptions): Promise<void> {
  reportProgress(5)
  const sourceFormat = getImageFormat(file)
  if (!sourceFormat) throw new Error('不支持的图片格式')

  const targetFormat = options.targetFormat

  // 图片压缩保持原图格式：SVG / HEIC 没有对应的本地编码器，直接给出明确提示。
  if (options.operation === 'compress' && !isExportFormat(targetFormat)) {
    throw new Error(`${getFormatLabel(targetFormat)} 暂不支持直接压缩，请切换到「格式转换」输出为 JPG、PNG 等格式`)
  }

  if (!isExportFormat(targetFormat)) {
    throw new Error(`暂不支持输出 ${getFormatLabel(targetFormat)} 格式`)
  }

  // 只有图片压缩功能会执行 JPG → JPG 元数据清理，格式转换保持独立。
  if (options.operation === 'compress' && options.compressionMode === 'lossless' && sourceFormat === 'jpeg' && targetFormat === 'jpeg') {
    const sourceBuffer = await file.arrayBuffer()
    reportProgress(45)
    const output = stripJpegMetadata(sourceBuffer)
    reportProgress(90)
    postMessage({
      type: 'result',
      blob: new Blob([output], { type: 'image/jpeg' }),
      outputName: getOutputName(file.name, options),
      losslessGuaranteed: true,
    })
    return
  }

  // 动态 GIF 压缩会丢失动画，明确拒绝而不是悄悄输出首帧。
  if (options.operation === 'compress' && sourceFormat === 'gif') {
    const buffer = await file.arrayBuffer()
    if (isAnimatedGif(buffer)) {
      throw new Error('动态 GIF 暂不支持压缩（会丢失动画），请切换到「格式转换」并选择其它格式')
    }
  }

  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('当前浏览器不支持 OffscreenCanvas，请使用最新版 Chrome、Edge 或 Firefox')
  }

  reportProgress(18)
  const decoded = await decodeImage(file, sourceFormat)
  reportProgress(42)

  const width = decoded.kind === 'bitmap' ? decoded.bitmap.width : decoded.width
  const height = decoded.kind === 'bitmap' ? decoded.bitmap.height : decoded.height
  if (!width || !height) {
    if (decoded.kind === 'bitmap') decoded.bitmap.close()
    throw new Error('图片尺寸无效，无法处理')
  }

  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    if (decoded.kind === 'bitmap') decoded.bitmap.close()
    throw new Error('无法创建图片处理画布')
  }

  // 不含透明通道的输出格式统一合成到白色背景。
  if (WHITE_BACKGROUND_FORMATS.has(targetFormat)) {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
  }

  if (decoded.kind === 'bitmap') {
    context.drawImage(decoded.bitmap, 0, 0)
    decoded.bitmap.close()
  } else {
    context.putImageData(new ImageData(decoded.rgba, width, height), 0, 0)
  }
  reportProgress(62)

  const isCompress = options.operation === 'compress'
  const isLossyCompress = isCompress && options.compressionMode === 'lossy'
  const isLosslessCompress = isCompress && options.compressionMode === 'lossless'

  let blob: Blob
  let losslessGuaranteed: boolean

  if (targetFormat === 'avif') {
    reportProgress(72)
    blob = await encodeAvif(context, width, height, options)
    // AVIF 的 lossless 选项走 YUV 域编码，RGB 往返转换仍可能有轻微舍入，按“高质量重编码”如实标注。
    losslessGuaranteed = !isCompress
  } else if (targetFormat === 'gif') {
    reportProgress(72)
    const imageData = context.getImageData(0, 0, width, height)
    // 有损压缩时用质量滑块降低调色板颜色数（8–256 色）。
    const maxColors = isLossyCompress ? Math.max(8, Math.round((clamp(options.quality, 0, 100) / 100) * 256)) : 256
    blob = encodeGifFrame(imageData.data, width, height, maxColors)
    // GIF 只有 256 色且需要重新量化，不承诺逐像素无损。
    losslessGuaranteed = !isCompress
  } else if (targetFormat === 'bmp') {
    reportProgress(72)
    const imageData = context.getImageData(0, 0, width, height)
    blob = encodeBmp(imageData.data, width, height)
    losslessGuaranteed = true
  } else if (targetFormat === 'tiff') {
    reportProgress(72)
    const imageData = context.getImageData(0, 0, width, height)
    const tiffBuffer = UTIF.encodeImage(imageData.data, width, height)
    blob = new Blob([tiffBuffer], { type: getFormatMime('tiff') })
    losslessGuaranteed = true
  } else if (targetFormat === 'ico') {
    reportProgress(72)
    const result = await encodeIco(canvas, width, height)
    blob = result.blob
    // 超出 256×256 会被等比缩小，此时不视为像素级无损。
    losslessGuaranteed = !isCompress || !result.scaled
  } else {
    // JPEG / PNG / WebP 使用浏览器原生编码器。
    const mime = getFormatMime(targetFormat)
    const quality = isLossyCompress ? clamp(options.quality, 1, 100) / 100 : 1
    blob = await canvas.convertToBlob({
      type: mime,
      ...(targetFormat === 'png' ? {} : { quality }),
    })
    if (blob.type !== mime) {
      throw new Error(`当前浏览器无法输出 ${getFormatLabel(targetFormat)} 格式`)
    }
    losslessGuaranteed = !isLosslessCompress || targetFormat === 'png' || targetFormat === 'jpeg'
  }

  reportProgress(96)
  postMessage({
    type: 'result',
    blob,
    outputName: getOutputName(file.name, options),
    losslessGuaranteed,
  })
}

workerScope.onmessage = async (event: MessageEvent<ImageWorkerMessage>) => {
  const message = event.data
  try {
    if (message.type === 'prepare-pdf-image') {
      await handlePreparePdfImage(message.file)
      return
    }
    await handleConvert(message.file, message.options)
  } catch (error) {
    postMessage({
      type: 'error',
      message: getRawErrorMessage(error) || '图片处理失败，请重试',
    })
  }
}