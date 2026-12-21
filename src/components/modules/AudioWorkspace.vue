<script setup lang="ts">
import { storeToRefs } from 'pinia'
import AudioSettingsPanel from '../settings/AudioSettingsPanel.vue'
import ModuleWorkspace from '../workspace/ModuleWorkspace.vue'
import { useWorkspaceUpload } from '../../composables/useWorkspaceUpload'
import { useAudioStore } from '../../stores/audio'
import type { AudioTask } from '../../types/audio'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../../types/workspace'
import { AUDIO_ACCEPT, AUDIO_FORMAT_CHIPS, AUDIO_INPUT_FORMATS, AUDIO_INPUT_ORDER } from '../../utils/audio'
import { estimateAudioOutputSize } from '../../utils/estimate'

const audioStore = useAudioStore()
const { tasks, isProcessing } = storeToRefs(audioStore)
const handleWorkspaceFiles = useWorkspaceUpload()

const audioInputLabels = AUDIO_INPUT_ORDER.map((format) => AUDIO_INPUT_FORMATS[format].label)

const upload: UploadZoneConfig = {
  accept: AUDIO_ACCEPT,
  icon: 'lucide:audio-lines',
  title: '拖拽音频文件到这里',
  activeTitle: '松开添加音频',
  hint: `支持 ${AUDIO_INPUT_ORDER.length} 种常见音频格式（${audioInputLabels.slice(0, 3).join(' / ')} 等），可导出 MP3 / WAV / OGG / AAC`,
  formats: AUDIO_FORMAT_CHIPS,
  ariaLabel: '选择或拖拽音频文件进行格式转换',
}

const actions: WorkspaceQueueActions = {
  clearTasks: audioStore.clearTasks,
  retryTask: audioStore.retryTask,
  removeTask: audioStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  if (task.module !== 'audio') return undefined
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
  handleWorkspaceFiles('audio', files)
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