/** 统一定义中文错误文案的识别与兜底规则，供各模块错误映射函数复用。 */

const CHINESE_PATTERN = /[\u3400-\u9fff]/

/** 读取异常对象的原始消息文本（不做任何翻译）。 */
export function getRawErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.trim()
  return typeof error === 'string' ? error.trim() : ''
}

/** 判断文本中是否已包含面向用户的中文提示。 */
export function hasChineseText(text: string): boolean {
  return CHINESE_PATTERN.test(text)
}

/** 已是中文提示则原样保留，否则回退为指定的中文兜底文案。 */
export function getErrorMessage(error: unknown, fallback: string): string {
  const message = getRawErrorMessage(error)
  if (!message) return fallback
  return hasChineseText(message) ? message : fallback
}