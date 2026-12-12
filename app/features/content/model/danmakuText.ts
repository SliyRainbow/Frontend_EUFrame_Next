/**
 * 规范化弹幕长度、控制字符和单行文本。
 *
 * 无有效内容时返回 null；渲染层使用文本节点，传输编码由对应协议处理。
 */
export const DANMAKU_MAX_LENGTH = 100

/** 不允许出现的字符集合 */
const FORBIDDEN_CHARS_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

export function sanitizeDanmaku(input: unknown): string | null {
  if (typeof input !== 'string') return null
  // 折叠所有空白（\n \r \t 等）为单个空格
  let text = input.replace(/\s+/g, ' ').trim()
  if (!text) return null
  // 移除控制 / 零宽 / 双向覆盖字符
  text = text.replace(FORBIDDEN_CHARS_RE, '')
  // 截断
  if (text.length > DANMAKU_MAX_LENGTH) text = text.slice(0, DANMAKU_MAX_LENGTH)
  // 清洗后又变空的不允许发
  text = text.trim()
  return text || null
}
