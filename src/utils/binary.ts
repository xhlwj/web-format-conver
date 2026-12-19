/** 将 TypedArray / ArrayBufferView / ArrayBuffer 统一转为独立的 ArrayBuffer（可用于 Worker transfer）。 */
export function toArrayBuffer(value: unknown): ArrayBuffer {
  if (value instanceof ArrayBuffer) return value
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
  }
  throw new Error('无法生成文件数据，请重试')
}