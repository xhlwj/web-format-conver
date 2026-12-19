import type { AudioInputFormat, AudioQuality, AudioTaskOptions } from '../types/audio'
import type { ExportFormat, ImageConversionOptions, ImageFormat } from '../types/converter'
import type {
  OfficeDocxFormat,
  OfficeTableFormat,
  OfficeTableSourceFormat,
  OfficeTaskOptions,
  OfficeWordSourceFormat,
} from '../types/office'
import type { PdfOperation } from '../types/pdf'
import { AUDIO_QUALITY_META, getAudioInputFormat } from './audio'
import { getImageFormat, isExportFormat } from './file'
import { getTableSourceFormat, getWordSourceFormat } from './office'

const MIN_ESTIMATE_BYTES = 64

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/* ------------------------------- 图片 ------------------------------- */

/**
 * 各格式的典型压缩率（字节 / 像素），用于从原文件大小反推像素量级。
 * 数值取自常见照片类图片的平均表现，仅用于“预估约 xx”，转换完成后以实际结果为准。
 */
const IMAGE_SOURCE_BPP: Partial<Record<ImageFormat, number>> = {
  jpeg: 0.28,
  png: 1.4,
  webp: 0.18,
  avif: 0.07,
  gif: 0.5,
  bmp: 3,
  tiff: 4,
  ico: 1,
  heic: 0.14,
}

/** 格式转换（保持原始尺寸与高质量输出）时各目标格式的字节 / 像素。 */
const IMAGE_CONVERT_BPP: Record<ExportFormat, number> = {
  jpeg: 0.34,
  png: 1.5,
  webp: 0.2,
  avif: 0.075,
  gif: 0.5,
  bmp: 3,
  tiff: 4,
  ico: 0.8,
}

/** 无损压缩保持原格式重编码时的典型体积比例。 */
const IMAGE_LOSSLESS_RATIO: Record<ExportFormat, number> = {
  jpeg: 0.96,
  png: 0.94,
  webp: 0.88,
  avif: 0.95,
  gif: 0.9,
  bmp: 1,
  tiff: 1,
  ico: 0.95,
}

const IMAGE_LOSSY_BPP: Partial<Record<ExportFormat, { base: number; span: number }>> = {
  jpeg: { base: 0.02, span: 0.33 },
  webp: { base: 0.012, span: 0.21 },
  avif: { base: 0.006, span: 0.072 },
}

function getEstimatedImagePixels(file: Pick<File, 'name' | 'size' | 'type'>): number | undefined {
  if (!Number.isFinite(file.size) || file.size <= 0) return undefined
  const sourceFormat = getImageFormat(file)
  if (!sourceFormat) return undefined
  // SVG 是矢量图，输出尺寸取决于栅格化尺寸，无法由文件体积反推像素量
  if (sourceFormat === 'svg') return undefined
  const sourceBpp = IMAGE_SOURCE_BPP[sourceFormat]
  return sourceBpp ? file.size / sourceBpp : undefined
}

function getTargetBytesPerPixel(
  target: ExportFormat,
  options: ImageConversionOptions,
): number {
  const isLossy = options.operation === 'compress' && options.compressionMode === 'lossy'
  if (!isLossy) return IMAGE_CONVERT_BPP[target]

  const ratio = clamp(options.quality, 1, 100) / 100
  const lossy = IMAGE_LOSSY_BPP[target]
  if (lossy) return lossy.base + lossy.span * ratio * ratio
  if (target === 'gif') {
    const colors = Math.max(8, Math.round(ratio * 256))
    return 0.1 + 0.45 * (colors / 256)
  }
  // PNG、BMP、TIFF、ICO 不受质量滑块影响，仍按无损重编码估算
  return IMAGE_CONVERT_BPP[target]
}

/** 估算图片转换 / 压缩后的输出大小（字节）；无法估算时返回 undefined。 */
export function estimateImageOutputSize(
  file: Pick<File, 'name' | 'size' | 'type'>,
  options: ImageConversionOptions,
): number | undefined {
  if (!Number.isFinite(file.size) || file.size <= 0) return undefined
  if (!getImageFormat(file)) return undefined
  if (!isExportFormat(options.targetFormat)) return undefined
  const target = options.targetFormat

  if (options.operation === 'compress' && options.compressionMode === 'lossless') {
    return Math.max(MIN_ESTIMATE_BYTES, Math.round(file.size * IMAGE_LOSSLESS_RATIO[target]))
  }

  const pixels = getEstimatedImagePixels({ name: file.name, size: file.size, type: file.type })
  if (pixels === undefined) return undefined

  if (target === 'ico') {
    // ICO 编码会缩放到最长边不超过 256px，估算值以缩放后的像素上限为准
    const scaledPixels = Math.min(pixels, 256 * 256)
    return Math.max(MIN_ESTIMATE_BYTES, Math.round(scaledPixels * IMAGE_CONVERT_BPP.ico + 22))
  }

  return Math.max(MIN_ESTIMATE_BYTES, Math.round(pixels * getTargetBytesPerPixel(target, options)))
}

/* ------------------------------- PDF ------------------------------- */

/** 图片转 PDF 会先转为高质量 JPEG（约 0.92），估算该步骤的字节 / 像素。 */
const PDF_EMBED_IMAGE_BPP = 0.3

/** 估算图片转 PDF 的输出大小：逐张按嵌入 JPEG 估算，再加少量 PDF 结构开销。 */
export function estimateImagesToPdfSize(
  files: Pick<File, 'name' | 'size' | 'type'>[],
): number | undefined {
  if (files.length === 0) return undefined
  let total = 0
  for (const file of files) {
    const pixels = getEstimatedImagePixels(file)
    if (pixels === undefined) return undefined
    total += pixels * PDF_EMBED_IMAGE_BPP
  }
  return Math.max(MIN_ESTIMATE_BYTES, Math.round(total * 1.02 + files.length * 1024))
}

/**
 * 估算 PDF 任务的输出大小。
 * - PDF 合并：输出体积与原文件总和接近，略去掉重复的对象表；
 * - 图片转 PDF：由每张图片的大小推算嵌入后的 JPEG 体积；
 * - PDF 转图片 / PDF 拆分：输出数量与页面渲染结果相关，缺少页数等前置信息时不估算。
 */
export function estimatePdfOutputSize(
  task: {
    operation: PdfOperation
    files: Pick<File, 'name' | 'size' | 'type'>[]
    size: number
  },
): number | undefined {
  if (!Number.isFinite(task.size) || task.size <= 0) return undefined
  if (task.operation === 'merge') {
    return Math.max(MIN_ESTIMATE_BYTES, Math.round(task.size * 0.97))
  }
  if (task.operation === 'images-to-pdf') {
    return estimateImagesToPdfSize(task.files)
  }
  return undefined
}

/* ------------------------------- 办公文档 ------------------------------- */

/** 表格互转的输出 / 输入体积经验比例（键为输入格式，子键为目标格式）。 */
const TABLE_SIZE_RATIO: Record<OfficeTableSourceFormat, Partial<Record<OfficeTableFormat, number>>> = {
  xlsx: { csv: 2.4, json: 4.2 },
  xls: { xlsx: 0.55, csv: 2, json: 3.4 },
  csv: { xlsx: 0.55, json: 1.8 },
  json: { xlsx: 0.32, csv: 0.55 },
}

/** Word 转文本的输出 / 输入体积经验比例（DOCX 为压缩容器，旧版 DOC 为二进制容器）。 */
const DOCX_SIZE_RATIO: Record<OfficeWordSourceFormat, Record<OfficeDocxFormat, number>> = {
  docx: { html: 0.3, txt: 0.2, markdown: 0.23 },
  doc: { html: 0.12, txt: 0.08, markdown: 0.09 },
}

/** 估算办公文档转换后的输出大小（字节）；同格式或无法识别的输入返回 undefined。 */
export function estimateOfficeOutputSize(
  file: Pick<File, 'name' | 'size' | 'type'>,
  options: OfficeTaskOptions,
): number | undefined {
  if (!Number.isFinite(file.size) || file.size <= 0) return undefined

  if (options.operation === 'table') {
    const source = getTableSourceFormat(file)
    if (!source) return undefined
    const ratio = TABLE_SIZE_RATIO[source][options.tableFormat]
    if (ratio === undefined) return undefined
    return Math.max(MIN_ESTIMATE_BYTES, Math.round(file.size * ratio))
  }

  const source = getWordSourceFormat(file)
  if (!source) return undefined
  return Math.max(MIN_ESTIMATE_BYTES, Math.round(file.size * DOCX_SIZE_RATIO[source][options.docxFormat]))
}

/* ------------------------------- 音频 ------------------------------- */

/** 浏览器无法读取时长时，按常见输入码率从文件大小反推时长（kbps）。 */
const AUDIO_FALLBACK_SOURCE_KBPS: Record<AudioInputFormat, number> = {
  mp3: 192,
  wav: 1411,
  ogg: 160,
  aac: 128,
  m4a: 160,
  flac: 850,
  opus: 128,
  wma: 160,
  aiff: 1411,
  amr: 12,
}

/** libvorbis VBR 档位对应的经验码率（kbps）。 */
const AUDIO_VORBIS_ESTIMATE_KBPS: Record<AudioQuality, number> = {
  standard: 128,
  high: 192,
  max: 256,
}

export interface AudioEstimateInput {
  size: number
  name?: string
  type?: string
  /** 源音频时长（秒），由浏览器元数据探测得到 */
  duration?: number
  /** 源音频采样率（仅 WAV 可直接从文件头读取） */
  sampleRate?: number
  /** 源音频声道数（仅 WAV 可直接从文件头读取） */
  channels?: number
}

/**
 * 估算音频转码后的输出大小（字节）。
 * 有损格式按目标码率 × 时长计算；WAV 按 PCM 16-bit 计算；
 * 时长未知时按常见输入码率从文件体积反推，用于给出量级参考。
 */
export function estimateAudioOutputSize(
  input: AudioEstimateInput,
  options: AudioTaskOptions,
): number | undefined {
  if (!Number.isFinite(input.size) || input.size <= 0) return undefined

  let duration = input.duration
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) {
    const inputFormat = input.name || input.type
      ? getAudioInputFormat({ name: input.name ?? '', type: input.type ?? '' })
      : undefined
    if (!inputFormat) return undefined
    const sourceKbps = AUDIO_FALLBACK_SOURCE_KBPS[inputFormat]
    duration = (input.size * 8) / (sourceKbps * 1000)
  }
  if (!Number.isFinite(duration) || duration <= 0) return undefined

  if (options.format === 'wav') {
    const sampleRate = input.sampleRate && input.sampleRate > 0 ? input.sampleRate : 44100
    const channels = input.channels && input.channels > 0 ? input.channels : 2
    return Math.max(44, Math.round(duration * sampleRate * channels * 2 + 44))
  }

  const kbps = options.format === 'ogg'
    ? AUDIO_VORBIS_ESTIMATE_KBPS[options.quality]
    : AUDIO_QUALITY_META[options.quality].bitrate
  const containerOverhead = options.format === 'mp3' ? 1.01 : options.format === 'aac' ? 1.03 : 1.02
  const bytes = (duration * kbps * 1000 / 8) * containerOverhead + 1024
  return Math.max(MIN_ESTIMATE_BYTES, Math.round(bytes))
}