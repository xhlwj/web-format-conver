declare module 'utif' {
  export interface UtifIfd {
    width: number
    height: number
    data?: Uint8Array
  }

  const UTIF: {
    decode(buffer: ArrayBuffer): UtifIfd[]
    decodeImage(buffer: ArrayBuffer, ifd: UtifIfd): void
    toRGBA8(ifd: UtifIfd): Uint8Array
    encodeImage(
      rgba: Uint8Array | Uint8ClampedArray,
      width: number,
      height: number,
      metadata?: Record<string, unknown>,
    ): ArrayBuffer
  }

  export default UTIF
}

declare module 'gifenc' {
  export type GifPalette = number[][]
  export type GifFormat = 'rgb565' | 'rgb444' | 'rgba4444'

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: {
      format?: GifFormat
      oneBitAlpha?: boolean | number
      clearAlpha?: boolean
      clearAlphaThreshold?: number
      clearAlphaColor?: number
    },
  ): GifPalette

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: GifFormat,
  ): Uint8Array

  export interface GifEncoderInstance {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: {
        palette?: GifPalette
        first?: boolean
        transparent?: boolean
        transparentIndex?: number
        delay?: number
        repeat?: number
        dispose?: number
      },
    ): void
    finish(): void
    bytes(): Uint8Array
    bytesView(): Uint8Array
  }

  export function GIFEncoder(options?: { auto?: boolean; initialCapacity?: number }): GifEncoderInstance
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const src: string
  export default src
}