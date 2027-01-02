/** IDs may arrive as JSON numbers or decimal strings; page models keep them exact as strings. */
export type ApiId = string | number

export function normalizeId(value: ApiId | null | undefined, field = 'id'): string {
  if (value === null || value === undefined) throw new Error(`${field} is required`)
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    throw new Error(`${field} must be an exact integer or a string`)
  }
  const normalized = String(value).trim()
  if (!normalized) throw new Error(`${field} is required`)
  return normalized
}

export function routeParamId(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' ? candidate.trim() : ''
}

export function routeQueryValue(value: unknown): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' && raw ? raw : undefined
}

export function routeQueryText(value: unknown, fallback = ''): string {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' ? raw.trim() : fallback
}

export function isValidId(value: string): boolean {
  return /^[1-9]\d*$/.test(value)
}

export function routeQueryId(value: unknown): string {
  const text = routeQueryText(value)
  return isValidId(text) ? text : ''
}

export function routeQueryOption<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  options?: { uppercase?: boolean }
): T {
  const text = routeQueryText(value)
  const normalized = options?.uppercase ? text.toUpperCase() : text
  return (allowed as readonly string[]).includes(normalized) ? normalized as T : fallback
}
