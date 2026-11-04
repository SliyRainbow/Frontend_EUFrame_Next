/**
 * 动态流里的相对时间：刚刚 / N 分钟前 / N 小时前 / 昨天 HH:mm / MM-DD / YYYY-MM-DD。
 *
 * 日历上的「昨天」「今年」都按业务时区（北京时间）判断，而不是浏览器所在时区——
 * 同一条动态在服务端渲染与客户端水合时必须算出同一个字符串，否则会触发水合不匹配。
 * 词语走 i18n；数字与日期格式沿用 [message-time](./message-time.ts) 的约定。
 */
import { parseMessageDate } from './message-time'

const BUSINESS_TIME_ZONE = 'Asia/Shanghai'
const MINUTE = 60_000
const HOUR = 60 * MINUTE

export type RelativeTimeTranslator = (key: string, values?: Record<string, unknown>) => string

function calendar(date: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date).map(part => [part.type, part.value]))
  return {
    year: parts.year ?? '',
    month: parts.month ?? '',
    day: parts.day ?? '',
    time: `${parts.hour}:${parts.minute}`,
    /** 按业务时区的日期序号，用来判断「昨天」 */
    dayIndex: Math.floor(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / (24 * HOUR))
  }
}

export function formatRelativeTime(
  value: string | null | undefined,
  t: RelativeTimeTranslator,
  now: Date = new Date()
): string {
  const date = parseMessageDate(value)
  if (!date) return ''
  const elapsed = now.getTime() - date.getTime()
  // 时钟偏差会让刚发的动态看起来来自「未来」，一律当作刚刚
  if (elapsed < MINUTE) return t('common.relativeTime.justNow')
  if (elapsed < HOUR) return t('common.relativeTime.minutes', { count: Math.floor(elapsed / MINUTE) })

  const then = calendar(date)
  const today = calendar(now)
  if (then.dayIndex === today.dayIndex) return t('common.relativeTime.hours', { count: Math.floor(elapsed / HOUR) })
  if (then.dayIndex === today.dayIndex - 1) return t('common.relativeTime.yesterday', { time: then.time })
  if (then.year === today.year) return `${then.month}-${then.day}`
  return `${then.year}-${then.month}-${then.day}`
}

export interface CalendarDay {
  /** YYYY-MM-DD，按天分组的键 */
  key: string
  /** 今天 / 昨天 / MM-DD / YYYY-MM-DD */
  label: string
  /** 当天的时刻 HH:mm */
  time: string
}

/** 按业务时区落在哪一天：浏览历史这类按天分组的列表用。时钟偏差带来的「未来」算作今天。 */
export function describeCalendarDay(
  value: string | null | undefined,
  t: RelativeTimeTranslator,
  now: Date = new Date()
): CalendarDay | null {
  const date = parseMessageDate(value)
  if (!date) return null
  const then = calendar(date)
  const today = calendar(now)
  const key = `${then.year}-${then.month}-${then.day}`
  let label = key
  if (then.dayIndex >= today.dayIndex) label = t('common.calendarDay.today')
  else if (then.dayIndex === today.dayIndex - 1) label = t('common.calendarDay.yesterday')
  else if (then.year === today.year) label = `${then.month}-${then.day}`
  return { key, label, time: then.time }
}
