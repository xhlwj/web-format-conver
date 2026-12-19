const SVG_MAX_SIDE = 4096
const SVG_DEFAULT_SIDE = 1024

function parseAbsoluteLength(value: string | null): number | undefined {
  if (!value) return undefined
  const match = /^\s*(\d*\.?\d+)\s*(px)?\s*$/i.exec(value)
  if (!match) return undefined
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

function parseViewBox(value: string | null): { width: number; height: number } | undefined {
  if (!value) return undefined
  const numbers = value.trim().split(/[\s,]+/).map(Number)
  if (numbers.length !== 4 || numbers.some((item) => !Number.isFinite(item))) return undefined
  const [, , width, height] = numbers
  return width > 0 && height > 0 ? { width, height } : undefined
}

/** 读取 SVG 的栅格化尺寸：优先 width/height 属性，其次 viewBox，最后使用默认尺寸。 */
export function resolveSvgSize(svgText: string): { width: number; height: number } {
  const documentNode = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  if (documentNode.querySelector('parsererror')) {
    throw new Error('无法解析该 SVG 文件，请检查文件是否完整')
  }
  const root = documentNode.documentElement
  if (!root || root.localName.toLowerCase() !== 'svg') {
    throw new Error('不是有效的 SVG 文件')
  }

  const attrWidth = parseAbsoluteLength(root.getAttribute('width'))
  const attrHeight = parseAbsoluteLength(root.getAttribute('height'))
  const viewBox = parseViewBox(root.getAttribute('viewBox'))

  let width: number
  let height: number
  if (attrWidth && attrHeight) {
    width = attrWidth
    height = attrHeight
  } else if (attrWidth && viewBox) {
    width = attrWidth
    height = attrWidth * (viewBox.height / viewBox.width)
  } else if (attrHeight && viewBox) {
    height = attrHeight
    width = attrHeight * (viewBox.width / viewBox.height)
  } else if (viewBox) {
    width = viewBox.width
    height = viewBox.height
  } else {
    width = SVG_DEFAULT_SIDE
    height = SVG_DEFAULT_SIDE
  }

  // 超大的矢量画布等比缩小，避免占用过多内存。
  const maxSide = Math.max(width, height)
  if (maxSide > SVG_MAX_SIDE) {
    const scale = SVG_MAX_SIDE / maxSide
    width *= scale
    height *= scale
  }

  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }
}

/**
 * 在主线程把 SVG 栅格化为 PNG 文件（借助 <img> 加载，脚本与外部资源不会执行）。
 * 生成的文件名保留原基础名，后续输出命名仍为 xxx-converted.<目标扩展名>。
 */
export async function rasterizeSvgFile(file: File): Promise<File> {
  const svgText = await file.text()
  const { width, height } = resolveSvgSize(svgText)

  const svgUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = new Image()
    image.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('无法渲染该 SVG 文件，可能包含不受支持的内容'))
      image.src = svgUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法创建画布来渲染 SVG')
    context.drawImage(image, 0, 0, width, height)

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('SVG 栅格化失败'))
      }, 'image/png')
    })

    const baseName = file.name.replace(/\.svg$/i, '').trim() || 'image'
    return new File([pngBlob], `${baseName}.png`, { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}