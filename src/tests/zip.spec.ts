import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { buildZipBlob } from '../utils/zip'

describe('ZIP 打包', () => {
  it('统一打包多个条目并为重名文件追加序号', async () => {
    const blob = await buildZipBlob([
      { name: 'page-1.png', blob: new Blob(['a']) },
      { name: 'page-1.png', blob: new Blob(['b']) },
    ])
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    expect(Object.keys(zip.files).sort()).toEqual(['page-1 (2).png', 'page-1.png'])
    expect(await zip.file('page-1.png')!.async('string')).toBe('a')
    expect(await zip.file('page-1 (2).png')!.async('string')).toBe('b')
  })
})