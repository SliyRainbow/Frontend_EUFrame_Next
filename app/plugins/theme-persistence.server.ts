import { defineNuxtPlugin, useColorMode, useRequestHeaders } from '#imports'
import { resolveInitialTheme } from '../utils/theme-cookie'

export default defineNuxtPlugin(() => {
  const { cookie } = useRequestHeaders(['cookie'])
  const initial = resolveInitialTheme(cookie)
  if (!initial.preference) return

  const colorMode = useColorMode()
  if (colorMode.preference !== initial.preference) colorMode.preference = initial.preference
})
