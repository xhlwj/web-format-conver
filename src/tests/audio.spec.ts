import { describe, expect, it } from 'vitest'
import {
  AUDIO_ACCEPT,
  AUDIO_INPUT_FORMATS,
  AUDIO_INPUT_ORDER,
  AUDIO_OUTPUT_META,
  AUDIO_OUTPUT_ORDER,
  AUDIO_QUALITY_META,
  buildAudioQualityLabel,
  buildAudioTranscodeJob,
  getAudioErrorMessage,
  getAudioInputFormat,
  getAudioOutputName,
  getAudioQualityBitrate,
  isSupportedAudioFile,
} from '../utils/audio'

describe('音频格式识别与命名', () => {
  it('按扩展名识别全部支持的输入格式，且扩展名优先于 MIME', () => {
    expect(AUDIO_INPUT_ORDER).toHaveLength(10)
    for (const format of AUDIO_INPUT_ORDER) {
      for (const extension of AUDIO_INPUT_FORMATS[format].extensions) {
        expect(getAudioInputFormat({ name: `sample.${extension}`, type: '' })).toBe(format)
      }
    }
    expect(getAudioInputFormat({ name: 'voice.OPUS', type: 'audio/ogg' })).toBe('opus')
    expect(getAudioInputFormat({ name: 'track.M4A', type: 'audio/ogg' })).toBe('m4a')
  })

  it('扩展名缺失或未知时回退到 MIME 类型', () => {
    expect(getAudioInputFormat({ name: 'recording', type: 'audio/mpeg' })).toBe('mp3')
    expect(getAudioInputFormat({ name: 'download.bin', type: 'audio/x-flac' })).toBe('flac')
    expect(getAudioInputFormat({ name: 'recording', type: 'AUDIO/MP4; codecs=mp4a' })).toBe('m4a')
    expect(getAudioInputFormat({ name: 'note.txt', type: 'text/plain' })).toBeUndefined()
  })

  it('校验支持范围并生成 accept 属性', () => {
    expect(isSupportedAudioFile({ name: 'a.wav', type: '' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'a.flac', type: '' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'a.mp4', type: 'video/mp4' })).toBe(false)
    expect(isSupportedAudioFile({ name: 'a.pdf', type: 'application/pdf' })).toBe(false)
    expect(AUDIO_ACCEPT).toContain('.mp3')
    expect(AUDIO_ACCEPT).toContain('.flac')
    expect(AUDIO_ACCEPT).toContain('.amr')
    expect(AUDIO_ACCEPT).toContain('audio/mpeg')
  })

  it('输出扩展名、MIME 与输出文件名符合约定', () => {
    expect(AUDIO_OUTPUT_ORDER).toEqual(['mp3', 'wav', 'ogg', 'aac'])
    expect(AUDIO_OUTPUT_META.mp3.extension).toBe('mp3')
    expect(AUDIO_OUTPUT_META.aac.extension).toBe('m4a')
    expect(AUDIO_OUTPUT_META.aac.mime).toBe('audio/mp4')
    expect(AUDIO_OUTPUT_META.wav.lossless).toBe(true)
    expect(AUDIO_OUTPUT_META.mp3.lossless).toBe(false)
    expect(getAudioOutputName('song.wav', 'mp3')).toBe('song.mp3')
    expect(getAudioOutputName('my.song.FLAC', 'aac')).toBe('my.song.m4a')
    expect(getAudioOutputName('.hidden', 'ogg')).toBe('.hidden.ogg')
  })
})

describe('音频转码参数与备注', () => {
  it('MP3 按码率档位输出，保留原始采样率与声道并移除元数据', () => {
    const job = buildAudioTranscodeJob('input.mp3', 'mp3', 'max')
    expect(job.outputName).toBe('output.mp3')
    expect(job.args[job.args.length - 1]).toBe('output.mp3')
    expect(job.args).toEqual(expect.arrayContaining(['-i', 'input.mp3', '-map', '0:a:0', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '320k']))
    expect(job.args).not.toContain('-ar')
    expect(job.args).not.toContain('-ac')
  })

  it('WAV 输出 PCM 16-bit 无损，忽略码率档位', () => {
    const low = buildAudioTranscodeJob('input.ogg', 'wav', 'standard')
    const high = buildAudioTranscodeJob('input.ogg', 'wav', 'max')
    expect(low).toEqual(high)
    expect(low.outputName).toBe('output.wav')
    expect(low.args).toEqual(expect.arrayContaining(['-c:a', 'pcm_s16le']))
    expect(low.args.some((arg) => arg === '-b:a' || arg.endsWith('k'))).toBe(false)
  })

  it('OGG 使用 Vorbis 可变质量，AAC 输出 m4a 并启用 faststart', () => {
    const ogg = buildAudioTranscodeJob('input.wav', 'ogg', 'high')
    expect(ogg.outputName).toBe('output.ogg')
    expect(ogg.args).toEqual(expect.arrayContaining(['-c:a', 'libvorbis', '-q:a', '6']))
    expect(ogg.args).not.toContain('-b:a')

    const aac = buildAudioTranscodeJob('input.wav', 'aac', 'standard')
    expect(aac.outputName).toBe('output.m4a')
    expect(aac.args).toEqual(expect.arrayContaining(['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart']))
    expect(aac.args[aac.args.length - 1]).toBe('output.m4a')
  })

  it('码率档位与任务备注随目标格式变化', () => {
    expect(getAudioQualityBitrate('standard')).toBe(128)
    expect(getAudioQualityBitrate('high')).toBe(192)
    expect(getAudioQualityBitrate('max')).toBe(320)
    expect(AUDIO_QUALITY_META.max.vorbisQuality).toBe(8)

    expect(buildAudioQualityLabel('wav', { format: 'mp3', quality: 'high' })).toBe('转码 MP3 · 192 kbps')
    expect(buildAudioQualityLabel('mp3', { format: 'mp3', quality: 'high' })).toBe('重新编码 MP3 · 192 kbps')
    expect(buildAudioQualityLabel('m4a', { format: 'aac', quality: 'max' })).toBe('重新编码 AAC · 320 kbps')
    expect(buildAudioQualityLabel('wav', { format: 'ogg', quality: 'standard' })).toBe('转码 OGG · 标准（VBR）')
    expect(buildAudioQualityLabel('mp3', { format: 'wav', quality: 'max' })).toBe('WAV · PCM 16-bit 无损')
  })
})

describe('音频错误提示', () => {
  it('保留已有中文错误信息', () => {
    expect(getAudioErrorMessage(new Error('文件内容为空，无法转码'))).toBe('文件内容为空，无法转码')
  })

  it('将引擎返回的英文错误映射为中文提示', () => {
    expect(getAudioErrorMessage(new Error('Invalid data found when processing input'))).toContain('无法解析该音频文件')
    expect(getAudioErrorMessage(new Error('could not allocate memory'))).toContain('内存不足')
    expect(getAudioErrorMessage(new Error('some unexpected failure'))).toBe('音频转换失败，请重试')
    expect(getAudioErrorMessage(null)).toBe('音频转换失败，请重试')
  })
})