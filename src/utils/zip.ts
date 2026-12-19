import JSZip from 'jszip'
import { getUniqueFileName } from './file'

export interface ZipEntry {
  name: string
  blob: Blob
}

/** 统一的 ZIP 打包入口：同名文件自动追加序号，统一使用 STORE（图片 / PDF 本身已压缩）。 */
export async function buildZipBlob(entries: ZipEntry[]): Promise<Blob> {
  const zip = new JSZip()
  const usedNames = new Set<string>()
  for (const entry of entries) {
    zip.file(getUniqueFileName(entry.name, usedNames), entry.blob)
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}