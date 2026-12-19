import { describe, expect, it } from 'vitest'
import { getErrorMessage, getRawErrorMessage, hasChineseText } from '../utils/error'

describe('错误归一化基础工具', () => {
  it('读取异常消息并识别中文文案', () => {
    expect(getRawErrorMessage(new Error('  失败  '))).toBe('失败')
    expect(getRawErrorMessage('  raw  ')).toBe('raw')
    expect(getRawErrorMessage(null)).toBe('')
    expect(hasChineseText('PDF 解析失败')).toBe(true)
    expect(hasChineseText('Invalid PDF')).toBe(false)
  })

  it('已是中文则保留，否则回退到指定兜底文案', () => {
    expect(getErrorMessage(new Error('文件为空'), '默认失败')).toBe('文件为空')
    expect(getErrorMessage(new Error('boom'), '默认失败')).toBe('默认失败')
    expect(getErrorMessage(undefined, '默认失败')).toBe('默认失败')
  })
})