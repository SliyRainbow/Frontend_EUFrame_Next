/**
 * 全站业务时区与日期时间格式化辅助。
 *
 * 统一绑定业务时区 `Asia/Shanghai`（与后端 `app.business-time-zone` 对齐），
 * 消除服务端渲染（UTC 容器）与浏览器客户端水合阶段因运行环境时区差异造成的日期跳变与水合失配。
 */
export const BUSINESS_TIME_ZONE = 'Asia/Shanghai'

export type BusinessDatePreset
  = | 'date'
    | 'dateTime'
    | 'shortDateTime'
    | 'mediumDate'
    | 'mediumDateTime'
    | 'shortMonthDate'
    | 'shortMonthDateTime'
    | 'compactMonthDayTime'
    | 'isoDate'
    | 'isoDateTime'

export type BusinessDateInvalidFallback = 'fallback' | 'raw'

export interface FormatBusinessTimestampOptions {
  locale?: string
  preset?: BusinessDatePreset
  formatOptions?: Omit<Intl.DateTimeFormatOptions, 'timeZone'>
  emptyFallback?: string
  invalidFallback?: BusinessDateInvalidFallback
}

const BUSINESS_DATE_PRESETS: Record<Exclude<BusinessDatePreset, 'isoDate' | 'isoDateTime'>, Intl.DateTimeFormatOptions> = {
  date: {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  },
  dateTime: {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  },
  shortDateTime: {
    dateStyle: 'short',
    timeStyle: 'short'
  },
  mediumDate: {
    dateStyle: 'medium'
  },
  mediumDateTime: {
    dateStyle: 'medium',
    timeStyle: 'short'
  },
  shortMonthDate: {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  },
  shortMonthDateTime: {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  },
  compactMonthDayTime: {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }
}

function formatBusinessIsoParts(date: Date, withTime: boolean): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {})
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? ''
  const datePart = `${part('year')}-${part('month')}-${part('day')}`
  return withTime ? `${datePart} ${part('hour')}:${part('minute')}` : datePart
}

export function formatBusinessTimestamp(
  iso: string | null | undefined,
  options: FormatBusinessTimestampOptions = {}
): string {
  const {
    locale = 'zh-CN',
    preset = 'dateTime',
    formatOptions,
    emptyFallback = '—',
    invalidFallback = 'fallback'
  } = options

  if (!iso) return emptyFallback
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) {
    return invalidFallback === 'raw' ? iso : emptyFallback
  }

  if (formatOptions) {
    return new Intl.DateTimeFormat(locale || 'zh-CN', {
      ...formatOptions,
      timeZone: BUSINESS_TIME_ZONE
    }).format(time)
  }

  if (preset === 'isoDate') return formatBusinessIsoParts(time, false)
  if (preset === 'isoDateTime') return formatBusinessIsoParts(time, true)

  return new Intl.DateTimeFormat(locale || 'zh-CN', {
    ...BUSINESS_DATE_PRESETS[preset],
    timeZone: BUSINESS_TIME_ZONE
  }).format(time)
}

export function formatBusinessDate(iso: string | null | undefined, locale: string, fallback = '—'): string {
  return formatBusinessTimestamp(iso, {
    locale,
    preset: 'date',
    emptyFallback: fallback,
    invalidFallback: 'fallback'
  })
}

export function formatBusinessDateTime(iso: string | null | undefined, locale: string, fallback = '—'): string {
  return formatBusinessTimestamp(iso, {
    locale,
    preset: 'dateTime',
    emptyFallback: fallback,
    invalidFallback: 'fallback'
  })
}
