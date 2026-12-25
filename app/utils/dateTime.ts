/**
 * 全站业务时区与日期时间格式化辅助。
 *
 * 统一绑定业务时区 `Asia/Shanghai`（与后端 `app.business-time-zone` 对齐），
 * 消除服务端渲染（UTC 容器）与浏览器客户端水合阶段因运行环境时区差异造成的日期跳变与水合失配。
 */
export const BUSINESS_TIME_ZONE = 'Asia/Shanghai'

export function formatBusinessDate(iso: string | null | undefined, locale: string, fallback = '—'): string {
  if (!iso) return fallback
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return fallback
  return new Intl.DateTimeFormat(locale || 'zh-CN', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(time)
}

export function formatBusinessDateTime(iso: string | null | undefined, locale: string, fallback = '—'): string {
  if (!iso) return fallback
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return fallback
  return new Intl.DateTimeFormat(locale || 'zh-CN', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(time)
}
