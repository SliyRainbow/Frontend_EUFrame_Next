const BUSINESS_TIME_ZONE = 'Asia/Shanghai'
const BUSINESS_OFFSET_MINUTES = 8 * 60

const localDateTimePattern = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/
const zonedDateTimePattern = /(Z|[+-]\d{2}:?\d{2})$/i

function parseLocalBusinessDate(value: string): Date | null {
  const match = value.match(localDateTimePattern)
  if (!match) return null
  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', fractionText = '0'] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const hour = Number(hourText)
  const minute = Number(minuteText)
  const second = Number(secondText)
  const milliseconds = Number(fractionText.slice(0, 3).padEnd(3, '0'))
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31
    || hour > 23 || minute > 59 || second > 59 || !Number.isFinite(milliseconds)) return null

  // The message API currently exposes LocalDateTime. Its business timezone is UTC+08:00.
  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, milliseconds)
    - BUSINESS_OFFSET_MINUTES * 60 * 1000
  const date = new Date(timestamp)
  return Number.isFinite(date.getTime()) ? date : null
}

export function parseMessageDate(value: string | null | undefined): Date | null {
  const normalized = value?.trim()
  if (!normalized) return null
  if (!zonedDateTimePattern.test(normalized)) return parseLocalBusinessDate(normalized)
  const timestamp = Date.parse(normalized)
  return Number.isFinite(timestamp) ? new Date(timestamp) : null
}

function parts(date: Date): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date)
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, part.value])
  )
}

export function formatMessageTime(value: string | null | undefined, now = new Date()): string {
  const date = parseMessageDate(value)
  if (!date) return ''
  const current = parts(now)
  const message = parts(date)
  if (message.year === current.year && message.month === current.month && message.day === current.day) {
    return `${message.hour}:${message.minute}`
  }
  return `${message.month}-${message.day}`
}
