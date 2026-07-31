import { watch } from 'vue'
import { defineNuxtPlugin, useColorMode } from '#imports'
import { normalizeThemeMode, resolveInitialTheme, serializeThemeCookie, serializeThemeCookieDeletion, shouldDeleteThemeShadowCookie } from '../utils/theme-cookie'

export default defineNuxtPlugin(() => {
  const colorMode = useColorMode()
  const initial = resolveInitialTheme(document.cookie)
  const currentPreference = normalizeThemeMode(colorMode.preference)

  // The module's hydration default must never overwrite a durable preference. Legacy values are
  // migrated once to the root-scoped v2 cookie without relying on its path-scoped cookie writer.
  if (initial.preference && initial.preference !== currentPreference) colorMode.preference = initial.preference

  const persist = (value: unknown) => {
    const preference = normalizeThemeMode(value)
    if (!preference) return
    const secure = location.protocol === 'https:'
    document.cookie = serializeThemeCookie(preference, secure)
    // @nuxtjs/color-mode 3.5.2 also writes a path-default cookie after this watcher. Remove that
    // shadow cookie on the next microtask so nested routes keep resolving the durable root value.
    if (shouldDeleteThemeShadowCookie(location.pathname)) queueMicrotask(() => { document.cookie = serializeThemeCookieDeletion(location.pathname, secure) })
  }

  const resolved = initial.preference ?? currentPreference
  if (resolved) persist(resolved)
  watch(() => colorMode.preference, persist, { flush: 'sync' })
})
