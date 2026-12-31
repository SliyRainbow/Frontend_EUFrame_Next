import type { ThemeMode } from '../types/layout'

export const THEME_COOKIE_KEY = 'euframe_color_mode_v2'
export const LEGACY_THEME_COOKIE_KEY = 'euframe_color_mode'
export const THEME_COOKIE_MAX_AGE = 31_536_000

const VALID_THEME_MODES = new Set<ThemeMode>(['light', 'dark', 'system'])

export function normalizeThemeMode(value: unknown): ThemeMode | null {
  if (typeof value !== 'string') return null
  const normalized = decodeURIComponent(value).trim().toLowerCase()
  return VALID_THEME_MODES.has(normalized as ThemeMode) ? normalized as ThemeMode : null
}

export function readThemeCookie(cookieHeader: string | null | undefined, key = THEME_COOKIE_KEY): ThemeMode | null {
  if (!cookieHeader) return null
  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=')
    if (separator < 0) continue
    if (segment.slice(0, separator).trim() !== key) continue
    return normalizeThemeMode(segment.slice(separator + 1).trim())
  }
  return null
}

export function resolveInitialTheme(cookieHeader: string | null | undefined): { preference: ThemeMode | null, migrated: boolean } {
  const current = readThemeCookie(cookieHeader)
  if (current) return { preference: current, migrated: false }
  const legacy = readThemeCookie(cookieHeader, LEGACY_THEME_COOKIE_KEY)
  return { preference: legacy, migrated: Boolean(legacy) }
}

export function defaultCookiePath(pathname: string): string {
  if (!pathname.startsWith('/') || pathname === '/') return '/'
  const lastSlash = pathname.lastIndexOf('/')
  return lastSlash <= 0 ? '/' : pathname.slice(0, lastSlash)
}

export function shouldDeleteThemeShadowCookie(pathname: string): boolean {
  return defaultCookiePath(pathname) !== '/'
}

export function serializeThemeCookieDeletion(pathname: string, secure = false): string {
  return [`${THEME_COOKIE_KEY}=`, `Path=${defaultCookiePath(pathname)}`, 'Max-Age=0', 'SameSite=Lax', ...(secure ? ['Secure'] : [])].join('; ')
}

export function serializeThemeCookie(preference: ThemeMode, secure = false): string {
  const normalized = normalizeThemeMode(preference)
  if (!normalized) throw new TypeError('Invalid color mode preference')
  return [
    `${THEME_COOKIE_KEY}=${encodeURIComponent(normalized)}`,
    'Path=/',
    `Max-Age=${THEME_COOKIE_MAX_AGE}`,
    'SameSite=Lax',
    ...(secure ? ['Secure'] : [])
  ].join('; ')
}
