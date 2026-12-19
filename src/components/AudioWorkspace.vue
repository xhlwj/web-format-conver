<script setup lang="ts">
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import AudioSettingsPanel from './AudioSettingsPanel.vue'
import ModuleWorkspace from './ModuleWorkspace.vue'
import { useAudioStore } from '../stores/audio'
import type { AudioTask } from '../types/audio'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../types/workspace'
import { AUDIO_ACCEPT, AUDIO_FORMAT_CHIPS } from '../utils/audio'
import { estimateAudioOutputSize } from '../utils/estimate'

const audioStore = useAudioStore()
const { tasks, isProcessing } = storeToRefs(audioStore)
const message = useMessage()

const upload: UploadZoneConfig = {
  accept: AUDIO_ACCEPT,
  icon: 'lucide:audio-lines',
  title: '拖拽音频文件到这里',
  activeTitle: '松开添加音频',
  hint: '支持 10 种常见音频格式，可导出 MP3 / WAV / OGG / AAC',
  formats: AUDIO_FORMAT_CHIPS,
  ariaLabel: '选择或拖拽音频文件进行格式转换',
}

const actions: WorkspaceQueueActions = {
  clearTasks: audioStore.clearTasks,
  retryTask: audioStore.retryTask,
  removeTask: audioStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  if (!('file' in task)) return undefined
  const audioTask = task as AudioTask
  return estimateAudioOutputSize({
    size: audioTask.size,
    name: audioTask.name,
    type: audioTask.type,
    duration: audioTask.sourceDuration,
    sampleRate: audioTask.sourceSampleRate,
    channels: audioTask.sourceChannels,
  }, audioStore.getOptions())
}

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const result = audioStore.addFiles(files)
  if (result.accepted > 0) message.success(`已添加 ${result.accepted} 个音频任务`)
  if (result.rejected.length > 0) {
    const preview = result.rejected.slice(0, 2).join('、')
    message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
  }
  if (result.largeFiles.length > 0) message.warning('检测到大音频文件，转码时可能占用较高内存，请避免同时处理过多文件')
}
</script>

<template>
  <ModuleWorkspace
    variant="audio"
    :upload="upload"
    :tasks="tasks"
    :is-processing="isProcessing"
    empty-description="还没有音频任务"
    empty-hint="添加 MP3、WAV、OGG、AAC 等音频后，可在这里查看进度与下载结果"
    zip-prefix="audio-results"
    :actions="actions"
    :estimate-size="estimateSize"
    @files="handleFiles"
  >
    <AudioSettingsPanel @start="audioStore.processQueue" />
  </ModuleWorkspace>
</template>