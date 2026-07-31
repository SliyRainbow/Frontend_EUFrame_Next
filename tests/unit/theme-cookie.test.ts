import { describe, expect, it } from 'vitest'
import {
  LEGACY_THEME_COOKIE_KEY,
  THEME_COOKIE_KEY,
  THEME_COOKIE_MAX_AGE,
  defaultCookiePath,
  normalizeThemeMode,
  readThemeCookie,
  resolveInitialTheme,
  serializeThemeCookie,
  serializeThemeCookieDeletion,
  shouldDeleteThemeShadowCookie
} from '../../app/utils/theme-cookie'

describe('theme cookie persistence', () => {
  it('serializes a durable root cookie and adds Secure only for HTTPS', () => {
    expect(serializeThemeCookie('dark')).toBe(`${THEME_COOKIE_KEY}=dark; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`)
    expect(serializeThemeCookie('system', true)).toBe(`${THEME_COOKIE_KEY}=system; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax; Secure`)
  })

  it('only deletes module shadow cookies outside the durable root path', () => {
    expect(defaultCookiePath('/')).toBe('/')
    expect(defaultCookiePath('/music')).toBe('/')
    expect(defaultCookiePath('/music/1959')).toBe('/music')
    expect(defaultCookiePath('/admin/system/site-basics')).toBe('/admin/system')
    expect(shouldDeleteThemeShadowCookie('/')).toBe(false)
    expect(shouldDeleteThemeShadowCookie('/music')).toBe(false)
    expect(shouldDeleteThemeShadowCookie('/music/1959')).toBe(true)
    expect(shouldDeleteThemeShadowCookie('/admin/system/site-basics')).toBe(true)
    expect(serializeThemeCookieDeletion('/music/1959')).toBe(`${THEME_COOKIE_KEY}=; Path=/music; Max-Age=0; SameSite=Lax`)
  })

  it('validates stored values and ignores malformed preferences', () => {
    expect(normalizeThemeMode('LIGHT')).toBe('light')
    expect(normalizeThemeMode('sepia')).toBeNull()
    expect(readThemeCookie(`${THEME_COOKIE_KEY}=javascript%3Aalert(1)`)).toBeNull()
    expect(() => serializeThemeCookie('sepia' as never)).toThrow(TypeError)
  })

  it('prefers v2 and migrates a valid legacy cookie when v2 is absent', () => {
    expect(resolveInitialTheme(`${LEGACY_THEME_COOKIE_KEY}=dark; ${THEME_COOKIE_KEY}=light`)).toEqual({ preference: 'light', migrated: false })
    expect(resolveInitialTheme(`x=1; ${LEGACY_THEME_COOKIE_KEY}=dark`)).toEqual({ preference: 'dark', migrated: true })
    expect(resolveInitialTheme(`${LEGACY_THEME_COOKIE_KEY}=invalid`)).toEqual({ preference: null, migrated: false })
  })
})
