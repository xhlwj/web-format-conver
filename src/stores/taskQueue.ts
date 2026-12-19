import type { TaskStatus } from '../types/task'

/** 任务关联的 Object URL 字段。 */
export interface TaskUrlFields {
  resultUrl?: string
  previewUrl?: string
}

/** 串行处理所有待处理任务；每完成一个任务后重新查找，兼容处理期间继续入队的任务。 */
export async function drainPendingTasks<T extends { id: string; status: TaskStatus }>(
  getTasks: () => readonly T[],
  processTask: (id: string) => Promise<void>,
): Promise<void> {
  let nextTask = getTasks().find((task) => task.status === 'pending')
  while (nextTask) {
    await processTask(nextTask.id)
    nextTask = getTasks().find((task) => task.status === 'pending')
  }
}

/** 回收任务结果相关的 Object URL，并清空字段，避免重试 / 移除 / 清空时泄漏。 */
export function revokeTaskObjectUrls(task: TaskUrlFields): void {
  if (task.resultUrl) {
    URL.revokeObjectURL(task.resultUrl)
    task.resultUrl = undefined
  }
  if (task.previewUrl) {
    URL.revokeObjectURL(task.previewUrl)
    task.previewUrl = undefined
  }
}