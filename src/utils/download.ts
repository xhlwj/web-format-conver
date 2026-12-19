import { saveAs } from 'file-saver'
import JSZip from 'jszip'

export interface DownloadableTask {
  resultBlob?: Blob
  outputName?: string
}

export function downloadTask(task: DownloadableTask): void {
  if (!task.resultBlob || !task.outputName) return
  saveAs(task.resultBlob, task.outputName)
}

function getUniqueName(fileName: string, usedNames: Set<string>): string {
  if (!usedNames.has(fileName)) {
    usedNames.add(fileName)
    return fileName
  }

  const dotIndex = fileName.lastIndexOf('.')
  const base = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName
  const extension = dotIndex > 0 ? fileName.slice(dotIndex) : ''
  let index = 2
  let candidate = `${base} (${index})${extension}`
  while (usedNames.has(candidate)) {
    index += 1
    candidate = `${base} (${index})${extension}`
  }
  usedNames.add(candidate)
  return candidate
}

export async function downloadTasksAsZip(tasks: DownloadableTask[], zipPrefix = 'converted-images'): Promise<void> {
  const successfulTasks = tasks.filter((task) => task.resultBlob && task.outputName)
  if (successfulTasks.length === 0) return

  const zip = new JSZip()
  const usedNames = new Set<string>()
  for (const task of successfulTasks) {
    const fileName = getUniqueName(task.outputName!, usedNames)
    zip.file(fileName, task.resultBlob!)
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  })
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-')
  saveAs(blob, `${zipPrefix}-${timestamp}.zip`)
}
