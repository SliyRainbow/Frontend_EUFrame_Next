/**
 * `<input type="datetime-local">` 的值（本地时区、精确到分钟，如 `2026-10-20T16:00`）与 ISO-8601 时刻互转。
 *
 * 后端存的是时刻（Instant）；店主在输入框里看、填的是自己所在时区的钟点。
 */

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** ISO 时刻 → 输入框的值；空或非法为空串。 */
export function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return ''
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}T${pad(time.getHours())}:${pad(time.getMinutes())}`
}

/** 输入框的值 → ISO 时刻；空或非法为 null。不带时区的日期时间按本地时区解释。 */
export function fromLocalDateTimeInput(value: string): string | null {
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) return null
  const time = new Date(trimmed)
  return Number.isFinite(time.getTime()) ? time.toISOString() : null
}
