import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAudioStore } from '../stores/audio'
import { useConverterStore } from '../stores/converter'
import { useOfficeStore } from '../stores/office'
import { usePdfStore } from '../stores/pdf'

function makeFile(name: string, type = '', size = 1024, lastModified?: number): File {
  return { name, type, size, lastModified } as File
}

describe('PDF 上传任务类型锁定与重置', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('初始状态可上传任意支持类型并自动切换对应功能', () => {
    const store = usePdfStore()
    expect(store.activeInputKind).toBeUndefined()

    const pdfResult = store.addFiles([makeFile('a.pdf', 'application/pdf')])
    expect(pdfResult.pdfCount).toBe(1)
    expect(pdfResult.mismatched).toEqual([])
    expect(store.operation).toBe('pdf-to-images')
    expect(store.activeInputKind).toBe('pdf')
  })

  it('同一任务下仅允许继续上传同类型文件', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.png', 'image/png')])
    expect(store.operation).toBe('images-to-pdf')
    expect(store.activeInputKind).toBe('image')

    const mismatch = store.addFiles([makeFile('b.pdf', 'application/pdf')])
    expect(mismatch.accepted).toBe(0)
    expect(mismatch.mismatched).toEqual(['b.pdf'])
    expect(store.operation).toBe('images-to-pdf')

    // 同类型文件可继续追加到当前批次
    const more = store.addFiles([makeFile('c.jpg', 'image/jpeg')])
    expect(more.imageCount).toBe(1)
    expect(store.tasksByOperation['images-to-pdf'][0].files.map((file) => file.name)).toEqual(['a.png', 'c.jpg'])
  })

  it('任务完成后恢复初始状态，可再次上传其他类型并自动切换功能', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.png', 'image/png')])
    store.tasksByOperation['images-to-pdf'][0].status = 'success'
    expect(store.activeInputKind).toBeUndefined()

    const result = store.addFiles([makeFile('b.pdf', 'application/pdf')])
    expect(result.pdfCount).toBe(1)
    expect(result.mismatched).toEqual([])
    expect(store.operation).toBe('pdf-to-images')
  })

  it('取消（移除任务）后恢复初始状态与初始功能', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.pdf', 'application/pdf')])
    const taskId = store.tasksByOperation['pdf-to-images'][0].id
    store.removeTask(taskId)
    expect(store.activeInputKind).toBeUndefined()
    expect(store.operation).toBe('images-to-pdf')

    const result = store.addFiles([makeFile('b.png', 'image/png')])
    expect(result.imageCount).toBe(1)
    expect(store.operation).toBe('images-to-pdf')
  })

  it('切换功能后按当前功能的队列判断，不会被其他功能里未完成的任务锁住', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.png', 'image/png')])
    expect(store.activeInputKind).toBe('image')

    // 手动切换到 PDF 合并：该功能暂无任务，应恢复为可上传任意支持类型的初始状态
    store.setOperation('merge')
    expect(store.activeInputKind).toBeUndefined()
    const result = store.addFiles([makeFile('b.pdf', 'application/pdf')])
    expect(result.pdfCount).toBe(1)
    expect(result.mismatched).toEqual([])
    expect(store.operation).toBe('merge')
    expect(store.tasksByOperation.merge[0].files[0].name).toBe('b.pdf')

    // 回到仍有未完成任务的图片转 PDF，锁定依然有效
    store.setOperation('images-to-pdf')
    expect(store.activeInputKind).toBe('image')
    const mismatch = store.addFiles([makeFile('c.pdf', 'application/pdf')])
    expect(mismatch.mismatched).toEqual(['c.pdf'])
  })

  it('PDF 相关功能间切换时沿用已上传的 PDF，无需重新上传', () => {
    const store = usePdfStore()
    const a = makeFile('a.pdf', 'application/pdf', 1024, 111)
    const b = makeFile('b.pdf', 'application/pdf', 1024, 222)
    store.addFiles([a, b])
    expect(store.operation).toBe('pdf-to-images')
    expect(store.tasksByOperation['pdf-to-images']).toHaveLength(2)

    // 切到 PDF 合并：两个 PDF 自动归并为合并批次待处理
    store.setOperation('merge')
    expect(store.operation).toBe('merge')
    expect(store.tasksByOperation['pdf-to-images']).toEqual([])
    expect(store.tasksByOperation.merge).toHaveLength(1)
    expect(store.tasksByOperation.merge[0].isBatch).toBe(true)
    expect(store.tasksByOperation.merge[0].files.map((file) => file.name)).toEqual(['a.pdf', 'b.pdf'])
    expect(store.activeInputKind).toBe('pdf')

    // 切换后同文件仍会被判重，无需重新上传
    const duplicate = store.addFiles([a])
    expect(duplicate.accepted).toBe(0)
    expect(duplicate.duplicates).toEqual(['a.pdf'])

    // 切到 PDF 拆分：合并批次自动拆为逐个文件的任务
    store.setOperation('split')
    expect(store.operation).toBe('split')
    expect(store.tasksByOperation.merge).toEqual([])
    expect(store.tasksByOperation.split).toHaveLength(2)
    expect(store.tasksByOperation.split.map((task) => task.files[0].name)).toEqual(['a.pdf', 'b.pdf'])

    // 切到不同输入类型的图片转 PDF：不沿用 PDF 文件，需要重新上传图片
    store.setOperation('images-to-pdf')
    expect(store.tasksByOperation['images-to-pdf']).toEqual([])
    expect(store.activeInputKind).toBeUndefined()
    const imageResult = store.addFiles([makeFile('c.png', 'image/png')])
    expect(imageResult.imageCount).toBe(1)
    expect(store.operation).toBe('images-to-pdf')

    // 图片任务完成后上传新 PDF：自动切回 PDF 功能，并带回此前上传的两个 PDF
    store.tasksByOperation['images-to-pdf'][0].status = 'success'
    const newPdf = store.addFiles([makeFile('d.pdf', 'application/pdf', 1024, 333)])
    expect(newPdf.pdfCount).toBe(1)
    expect(store.operation).toBe('pdf-to-images')
    expect(store.tasksByOperation.split).toEqual([])
    expect(store.tasksByOperation['pdf-to-images'].map((task) => task.files[0].name)).toEqual([
      'a.pdf',
      'b.pdf',
      'd.pdf',
    ])
  })

  it('同类型 PDF 功能间切换会重置旧的转换结果，按新功能重新待处理', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.pdf', 'application/pdf', 1024, 111)])
    const task = store.tasksByOperation['pdf-to-images'][0]
    task.status = 'success'
    task.progress = 100
    task.resultBlob = {} as Blob
    task.note = '已导出 2 页'

    store.setOperation('merge')
    const merged = store.tasksByOperation.merge[0]
    expect(merged.status).toBe('pending')
    expect(merged.progress).toBe(0)
    expect(merged.resultBlob).toBeUndefined()
    expect(merged.note).toBeUndefined()
    expect(merged.operation).toBe('merge')
    expect(merged.files.map((file) => file.name)).toEqual(['a.pdf'])
  })

  it('清空列表后恢复初始状态与初始功能', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.pdf', 'application/pdf')])
    store.addFiles([makeFile('b.pdf', 'application/pdf')])
    expect(store.operation).toBe('pdf-to-images')
    expect(store.tasksByOperation['pdf-to-images']).toHaveLength(2)

    store.clearTasks()
    expect(store.tasksByOperation['pdf-to-images']).toEqual([])
    expect(store.activeInputKind).toBeUndefined()
    expect(store.operation).toBe('images-to-pdf')
  })
})

describe('办公文档上传任务类型锁定与重置', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('初始状态可上传任意支持类型并自动切换对应功能', () => {
    const store = useOfficeStore()
    expect(store.activeInputKind).toBeUndefined()

    const result = store.addFiles([makeFile('合同.docx')])
    expect(result.docxCount).toBe(1)
    expect(result.mismatched).toEqual([])
    expect(store.operation).toBe('docx')
    expect(store.activeInputKind).toBe('docx')
  })

  it('同一任务下仅允许继续上传同类型文件', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('报表.xlsx')])
    expect(store.operation).toBe('table')

    const mismatch = store.addFiles([makeFile('合同.docx')])
    expect(mismatch.accepted).toBe(0)
    expect(mismatch.mismatched).toEqual(['合同.docx'])
    expect(store.operation).toBe('table')

    const more = store.addFiles([makeFile('data.csv')])
    expect(more.tableCount).toBe(1)
    expect(store.tasksByOperation.table).toHaveLength(2)
  })

  it('任务完成后恢复初始状态并允许上传其他类型', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('合同.docx')])
    store.tasksByOperation.docx[0].status = 'success'
    expect(store.activeInputKind).toBeUndefined()

    const result = store.addFiles([makeFile('报表.xlsx')])
    expect(result.tableCount).toBe(1)
    expect(result.mismatched).toEqual([])
    expect(store.operation).toBe('table')
  })

  it('切换功能后按当前功能的队列判断，不会被其他功能里未完成的任务锁住', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('合同.docx')])
    expect(store.activeInputKind).toBe('docx')

    store.setOperation('table')
    expect(store.activeInputKind).toBeUndefined()
    const result = store.addFiles([makeFile('报表.xlsx')])
    expect(result.tableCount).toBe(1)
    expect(result.mismatched).toEqual([])
    expect(store.tasksByOperation.table[0].name).toBe('报表.xlsx')

    store.setOperation('docx')
    expect(store.activeInputKind).toBe('docx')
    const mismatch = store.addFiles([makeFile('数据.csv')])
    expect(mismatch.mismatched).toEqual(['数据.csv'])
  })

  it('取消（清空 / 移除任务）后恢复初始状态与初始功能', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('合同.docx')])
    const taskId = store.tasksByOperation.docx[0].id
    store.removeTask(taskId)
    expect(store.activeInputKind).toBeUndefined()
    expect(store.operation).toBe('table')

    store.addFiles([makeFile('合同.docx')])
    store.clearTasks()
    expect(store.tasksByOperation.docx).toEqual([])
    expect(store.activeInputKind).toBeUndefined()
    expect(store.operation).toBe('table')

    const result = store.addFiles([makeFile('报表.xlsx')])
    expect(result.tableCount).toBe(1)
  })

  it('处理中锁定功能切换，完成后恢复切换能力；任务带模块判别字段', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('报表.xlsx')])
    expect(store.tasksByOperation.table[0].module).toBe('office')

    store.isProcessing = true
    store.setOperation('docx')
    expect(store.operation).toBe('table')

    store.isProcessing = false
    store.setOperation('docx')
    expect(store.operation).toBe('docx')
  })
})

describe('PDF 处理中功能切换锁定', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('处理中拒绝切换功能，任务带模块判别字段', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.pdf', 'application/pdf')])
    expect(store.operation).toBe('pdf-to-images')
    expect(store.tasksByOperation['pdf-to-images'][0].module).toBe('pdf')

    store.isProcessing = true
    store.setOperation('merge')
    expect(store.operation).toBe('pdf-to-images')
    expect(store.tasksByOperation['pdf-to-images']).toHaveLength(1)

    store.isProcessing = false
    store.setOperation('merge')
    expect(store.operation).toBe('merge')
    expect(store.tasksByOperation.merge).toHaveLength(1)
  })
})

describe('PDF 批次任务移除单个文件', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('移除批次中的单个文件时只删除该文件并更新任务信息', () => {
    const store = usePdfStore()
    const first = makeFile('a.png', 'image/png', 2048)
    const second = makeFile('b.png', 'image/png', 1024)
    store.addFiles([first, second])
    const task = store.tasksByOperation['images-to-pdf'][0]

    store.removeTask(task.id, 0)
    expect(store.tasksByOperation['images-to-pdf']).toHaveLength(1)
    expect(task.files.map((file) => file.name)).toEqual(['b.png'])
    expect(task.size).toBe(1024)
    expect(task.name).toBe('b.png')
    expect(task.type).toBe('image/png')
    expect(store.operation).toBe('images-to-pdf')
    expect(store.activeInputKind).toBe('image')
  })

  it('移除批次中最后一个文件后删除整个任务并恢复初始功能', () => {
    const store = usePdfStore()
    store.addFiles([
      makeFile('a.pdf', 'application/pdf', 2048),
      makeFile('b.pdf', 'application/pdf', 1024),
    ])
    store.setOperation('merge')
    const task = store.tasksByOperation.merge[0]
    expect(task.name).toBe('a.pdf 等 2 个 PDF')

    store.removeTask(task.id, 0)
    expect(task.files.map((file) => file.name)).toEqual(['b.pdf'])
    expect(task.name).toBe('b.pdf')
    expect(task.size).toBe(1024)
    expect(task.type).toBe('application/pdf')

    store.removeTask(task.id, 0)
    expect(store.tasksByOperation.merge).toHaveLength(0)
    expect(store.operation).toBe('images-to-pdf')
  })

  it('不传 fileIndex 时仍移除整个任务，处理中的任务不可移除', () => {
    const store = usePdfStore()
    const first = makeFile('a.png', 'image/png', 2048)
    const second = makeFile('b.png', 'image/png', 1024)
    store.addFiles([first, second])
    const task = store.tasksByOperation['images-to-pdf'][0]

    store.removeTask(task.id)
    expect(store.tasksByOperation['images-to-pdf']).toHaveLength(0)

    store.addFiles([first, second])
    const processing = store.tasksByOperation['images-to-pdf'][0]
    processing.status = 'processing'
    store.removeTask(processing.id, 0)
    expect(processing.files.map((file) => file.name)).toEqual(['a.png', 'b.png'])
    expect(store.tasksByOperation['images-to-pdf']).toHaveLength(1)
  })

  it('已完成任务移除文件后重置为待处理，旧结果失效', () => {
    const store = usePdfStore()
    const first = makeFile('a.png', 'image/png', 2048)
    const second = makeFile('b.png', 'image/png', 1024)
    store.addFiles([first, second])
    const task = store.tasksByOperation['images-to-pdf'][0]
    Object.assign(task, {
      status: 'success',
      progress: 100,
      resultBlob: new Blob(['pdf']),
      resultSize: 3,
      outputName: 'a-images.pdf',
      note: '共 2 页',
      options: store.getOptions('images-to-pdf'),
    })

    store.removeTask(task.id, 1)
    expect(task.files.map((file) => file.name)).toEqual(['a.png'])
    expect(task.status).toBe('pending')
    expect(task.progress).toBe(0)
    expect(task.resultBlob).toBeUndefined()
    expect(task.resultSize).toBeUndefined()
    expect(task.outputName).toBeUndefined()
    expect(task.note).toBeUndefined()
    expect(task.options).toBeUndefined()
  })
})

describe('同一文件重复上传检查', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('PDF 工具跳过已存在及本次重复选择的文件', () => {
    const store = usePdfStore()
    store.addFiles([makeFile('a.png', 'image/png', 2048, 111)])

    // 同名同大小但修改时间不同，视为不同文件
    const other = store.addFiles([makeFile('a.png', 'image/png', 2048, 222)])
    expect(other.imageCount).toBe(1)
    expect(other.duplicates).toEqual([])

    // 已存在的文件再次上传（含同一批次内重复选择）会被跳过并提示
    const duplicate = store.addFiles([
      makeFile('a.png', 'image/png', 2048, 111),
      makeFile('a.png', 'image/png', 2048, 111),
    ])
    expect(duplicate.accepted).toBe(0)
    expect(duplicate.duplicates).toEqual(['a.png', 'a.png'])
    expect(store.tasksByOperation['images-to-pdf'][0].files).toHaveLength(2)
  })

  it('办公文档跳过已存在的文件', () => {
    const store = useOfficeStore()
    store.addFiles([makeFile('报表.xlsx', '', 2048, 111)])
    const duplicate = store.addFiles([makeFile('报表.xlsx', '', 2048, 111)])
    expect(duplicate.accepted).toBe(0)
    expect(duplicate.duplicates).toEqual(['报表.xlsx'])
    expect(store.tasksByOperation.table).toHaveLength(1)

    store.clearTasks()
    const again = store.addFiles([makeFile('报表.xlsx', '', 2048, 111)])
    expect(again.tableCount).toBe(1)
  })

  it('图片与音频模块同样跳过重复文件', () => {
    const imageStore = useConverterStore()
    const image = makeFile('photo.png', 'image/png', 2048, 111)
    expect(imageStore.addFiles([image, image]).accepted).toBe(1)
    const imageDup = imageStore.addFiles([image])
    expect(imageDup.accepted).toBe(0)
    expect(imageDup.duplicates).toEqual(['photo.png'])

    const audioStore = useAudioStore()
    const audio = makeFile('song.mp3', 'audio/mpeg', 4096, 222)
    expect(audioStore.addFiles([audio]).accepted).toBe(1)
    const audioDup = audioStore.addFiles([audio])
    expect(audioDup.accepted).toBe(0)
    expect(audioDup.duplicates).toEqual(['song.mp3'])
  })
})