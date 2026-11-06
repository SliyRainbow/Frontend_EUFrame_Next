/**
 * 弹幕文本前置清洗。
 *
 * 防御目的：
 *   - 长度上限：避免发巨大字符串拖累网络 / 后端 / 其它观众客户端
 *   - 控制字符：移除零宽字符 / 双向覆盖等可被滥用做 UI 欺骗的码点
 *   - 换行折叠：弹幕是单行体，多行内容压成空格
 *
 * 不做转义/编码：播放器插件使用 textContent；这一层只确保"内容本身"是合规的。
 *
 * 返回 null 表示"不该发出去"——空白、纯控制字符、超长截断后仍空。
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
