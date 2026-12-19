import { saveAs } from 'file-saver'
import { buildZipBlob } from './zip'

export interface DownloadableTask {
  resultBlob?: Blob
  outputName?: string
}

export function downloadTask(task: DownloadableTask): void {
  if (!task.resultBlob || !task.outputName) return
  saveAs(task.resultBlob, task.outputName)
}

export async function downloadTasksAsZip(tasks: DownloadableTask[], zipPrefix = 'converted-images'): Promise<void> {
  const successfulTasks = tasks.filter((task) => task.resultBlob && task.outputName)
  if (successfulTasks.length === 0) return

  const blob = await buildZipBlob(successfulTasks.map((task) => ({
    name: task.outputName!,
    blob: task.resultBlob!,
  })))
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-')
  saveAs(blob, `${zipPrefix}-${timestamp}.zip`)
}