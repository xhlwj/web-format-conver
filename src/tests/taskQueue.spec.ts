import { afterEach, describe, expect, it, vi } from 'vitest'
import { drainPendingTasks, revokeTaskObjectUrls } from '../stores/taskQueue'

interface QueueItem {
  id: string
  status: 'pending' | 'processing' | 'success' | 'error'
}

describe('任务队列执行器', () => {
  it('串行处理待处理任务，并兼容处理期间新增的待处理任务', async () => {
    const tasks: QueueItem[] = [
      { id: 'a', status: 'pending' },
      { id: 'b', status: 'success' },
      { id: 'c', status: 'pending' },
    ]
    const visited: string[] = []

    await drainPendingTasks(() => tasks, async (id) => {
      visited.push(id)
      const task = tasks.find((item) => item.id === id)
      if (task) task.status = 'success'
      if (id === 'a') tasks.push({ id: 'd', status: 'pending' })
    })

    expect(visited).toEqual(['a', 'c', 'd'])
    expect(tasks.every((task) => task.status === 'success')).toBe(true)
  })

  it('回收结果相关的 Object URL 并清空字段', () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', { revokeObjectURL: revoke })
    const task: { resultUrl?: string; previewUrl?: string } = {
      resultUrl: 'blob:result',
      previewUrl: 'blob:preview',
    }
    revokeTaskObjectUrls(task)
    expect(revoke).toHaveBeenCalledWith('blob:result')
    expect(revoke).toHaveBeenCalledWith('blob:preview')
    expect(task.resultUrl).toBeUndefined()
    expect(task.previewUrl).toBeUndefined()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })
})