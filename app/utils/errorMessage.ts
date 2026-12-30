/** Convert an arbitrary failure into an SSR-payload-safe message. */
export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return fallback
}

export type MessageTranslator = (key: string, values?: Record<string, unknown>) => string

/** 传输层只携带 code，任何带 key 的错误都长这样；SSR 负载反序列化后的 NuxtError 通过 statusCode / data 保留状态。 */
interface KeyedError {
  code?: string
  problem?: { detail?: unknown } | null
  cause?: unknown
  data?: unknown
  statusCode?: number
}

const TRANSPORT_DIAGNOSTIC_PATTERN = /^(?:\[[A-Z]+\]\s+|(?:FetchError|TypeError):\s*)|https?:\/\/|\bfetch failed\b|\bFailed to fetch\b|\bLoad failed\b|\bNetworkError\b/i

function isTransportError(error: unknown, raw: string): boolean {
  if (error && typeof error === 'object' && typeof (error as KeyedError).statusCode === 'number') {
    return true
  }
  return TRANSPORT_DIAGNOSTIC_PATTERN.test(raw)
}

/**
 * 解析要展示给用户的错误文案，优先级：
 *   1. 后端下发的具体文案（已经是本地化过的业务描述）
 *   2. 翻译 `code`（后端下发的，或调用 unwrap 时传入的兜底 key）
 *   3. 调用方的通用兜底 key
 *
 * 传输层不持有用户可见字面量，所以展示语言在这里才确定。
 * 注意：不要用返回值判断业务状态，判定依据只有 HTTP 状态码与业务码。
 */
export function resolveErrorMessage(error: unknown, t: MessageTranslator, fallbackKey: string): string {
  let source = error as KeyedError | null
  // Nuxt may wrap API errors or serialize metadata under `data`; inspect a bounded chain without losing localization metadata.
  for (let depth = 0; depth < 3 && !source?.code && !source?.problem?.detail; depth++) {
    const next = source?.cause && typeof source.cause === 'object'
      ? source.cause
      : source?.data && typeof source.data === 'object'
        ? source.data
        : null
    if (!next) break
    source = next as KeyedError
  }
  const key = source?.code
  const raw = error instanceof Error
    ? error.message.trim()
    : error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string'
      ? ((error as { message: string }).message).trim()
      : ''
  const serverMessage = source?.problem?.detail
  if (typeof serverMessage === 'string' && serverMessage.trim() && serverMessage.trim() !== key) return serverMessage.trim()
  // message 等于 key 表示后端没给文案，unwrap 只是把 key 放进了 Error.message
  // A fetch/network or SSR-deserialized HTTP diagnostic message is not localized copy and may contain internal URLs.
  if (!key && raw && !isTransportError(error, raw)) return raw
  for (const candidate of [key, fallbackKey]) {
    if (!candidate) continue
    const translated = t(candidate)
    if (translated && translated !== candidate) return translated
  }
  return t(fallbackKey)
}

/**
 * 解析交互动作（提交评论、重载回复等）展示在内联错误条上的用户文案：
 *   1. 后端下发的 problem.detail
 *   2. code 对应的 i18n 译文
 *   3. 非传输诊断且不等于 code 的显式 Error.message
 *   4. 调用方兜底 key
 */
export function resolveActionErrorMessage(error: unknown, t: MessageTranslator, fallbackKey: string): string {
  const source = error as KeyedError | null
  const key = source?.code
  const serverMessage = source?.problem?.detail
  if (typeof serverMessage === 'string' && serverMessage.trim() && serverMessage.trim() !== key) {
    return serverMessage.trim()
  }
  if (key) {
    const translated = t(key)
    if (translated && translated !== key) return translated
  }
  const raw = error instanceof Error
    ? error.message.trim()
    : error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string'
      ? ((error as { message: string }).message).trim()
      : ''
  if (raw && raw !== key && !isTransportError(error, raw)) return raw
  return resolveErrorMessage(error, t, fallbackKey)
}
