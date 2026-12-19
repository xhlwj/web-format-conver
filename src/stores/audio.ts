import { defineStore } from 'pinia'
import { convertAudio } from '../services/audioConverter'
import type { AddFilesResult } from '../types/converter'
import type {
  AudioOutputFormat,
  AudioQuality,
  AudioTask,
  AudioTaskOptions,
} from '../types/audio'
import { createTaskId } from '../utils/file'
import {
  AUDIO_LARGE_FILE_THRESHOLD,
  AUDIO_OUTPUT_META,
  getAudioErrorMessage,
  getAudioInputFormat,
  getAudioInputMime,
  isSupportedAudioFile,
} from '../utils/audio'
import { probeAudioMeta } from '../utils/audioMeta'

interface AudioState {
  format: AudioOutputFormat
  quality: AudioQuality
  tasks: AudioTask[]
  isProcessing: boolean
}

function revokeTaskUrls(task: AudioTask): void {
  if (task.resultUrl) {
    URL.revokeObjectURL(task.resultUrl)
    task.resultUrl = undefined
  }
}

export const useAudioStore = defineStore('audio', {
  state: (): AudioState => ({
    format: 'mp3',
    quality: 'high',
    tasks: [],
    isProcessing: false,
  }),

  actions: {
    getOptions(): AudioTaskOptions {
      return {
        format: this.format,
        quality: this.quality,
      }
    },

    addFiles(fileList: File[] | FileList): AddFilesResult {
      const files = Array.from(fileList)
      const result: AddFilesResult = { accepted: 0, rejected: [], largeFiles: [] }

      for (const file of files) {
        if (!isSupportedAudioFile(file)) {
          result.rejected.push(file.name)
          continue
        }
        if (file.size >= AUDIO_LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
        const inputFormat = getAudioInputFormat(file)
        const task: AudioTask = {
          id: createTaskId(),
          file,
          name: file.name,
          size: file.size,
          type: file.type || (inputFormat ? getAudioInputMime(inputFormat) : 'audio/*'),
          status: 'pending',
          progress: 0,
          addedAt: Date.now(),
          icon: 'lucide:audio-lines',
        }
        this.tasks.push(task)
        // 异步读取时长 / 采样率，仅用于任务列表展示预估输出大小，不阻塞文件入队
        void this.refreshAudioMeta(task)
        result.accepted += 1
      }
      return result
    },

    async refreshAudioMeta(task: AudioTask): Promise<void> {
      const meta = await probeAudioMeta(task.file)
      if (meta.duration !== undefined) task.sourceDuration = meta.duration
      if (meta.sampleRate !== undefined) task.sourceSampleRate = meta.sampleRate
      if (meta.channels !== undefined) task.sourceChannels = meta.channels
    },

    async processQueue(): Promise<void> {
      if (this.isProcessing) return
      this.isProcessing = true
      try {
        let nextTask = this.tasks.find((task) => task.status === 'pending')
        while (nextTask) {
          await this.processTask(nextTask.id)
          nextTask = this.tasks.find((task) => task.status === 'pending')
        }
      } finally {
        this.isProcessing = false
      }
    },

    async processTask(id: string): Promise<void> {
      const task = this.tasks.find((item) => item.id === id)
      if (!task || task.status === 'processing') return

      revokeTaskUrls(task)
      const options = this.getOptions()
      const meta = AUDIO_OUTPUT_META[options.format]
      Object.assign(task, {
        status: 'processing',
        progress: 0,
        error: undefined,
        resultBlob: undefined,
        resultSize: undefined,
        outputName: undefined,
        note: undefined,
        options,
        icon: meta.icon,
      })

      const onProgress = (progress: number) => {
        task.progress = Math.min(99, Math.max(task.progress, Math.round(progress)))
      }

      try {
        const result = await convertAudio(task.file, options, onProgress)
        Object.assign(task, {
          status: 'success',
          progress: 100,
          resultBlob: result.blob,
          resultSize: result.blob.size,
          resultUrl: URL.createObjectURL(result.blob),
          outputName: result.outputName,
          note: result.note,
          icon: result.icon,
        })
      } catch (error) {
        Object.assign(task, {
          status: 'error',
          progress: 0,
          error: getAudioErrorMessage(error, '音频转换失败，请重试'),
        })
      }
    },

    async retryTask(id: string): Promise<void> {
      const task = this.tasks.find((item) => item.id === id)
      if (!task || task.status !== 'error') return
      task.status = 'pending'
      task.error = undefined
      await this.processQueue()
    },

    removeTask(id: string): void {
      const index = this.tasks.findIndex((task) => task.id === id)
      if (index < 0 || this.tasks[index].status === 'processing') return
      const [task] = this.tasks.splice(index, 1)
      revokeTaskUrls(task)
    },

    clearTasks(): void {
      if (this.isProcessing) return
      for (const task of this.tasks) revokeTaskUrls(task)
      this.tasks = []
    },
  },
})