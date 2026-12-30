/**
 * 防止客户端插件在 Vue 组件 setup() 之外调用 useI18n() 导致启动时抛出
 * vue-i18n SyntaxError: 26 (MUST_BE_CALL_SETUP_TOP) 的回归测试。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import * as nuxtImports from '#imports'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import { useCheckIn } from '../../app/composables/user/useCheckIn'

const APP_DIR = resolve(__dirname, '../../app')
const PLUGINS_DIR = join(APP_DIR, 'plugins')

function resolveLocalModule(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null
  const base = resolve(dirname(fromFile), specifier)
  const candidates = [base, `${base}.ts`, `${base}.mts`, join(base, 'index.ts')]
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

function collectRuntimeImports(source: string): string[] {
  const imports: string[] = []
  const pattern = /^\s*import\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/gm
  for (const match of source.matchAll(pattern)) {
    const specifier = match[1]
    if (specifier) imports.push(specifier)
  }
  return imports
}

describe('plugin i18n client-boot safety', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    nuxtImports.resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    nuxtImports.resetNuxtImportMocks()
  })

  it('allows useMessageCenter to initialize and translate outside Vue setup() without calling useI18n()', async () => {
    const useI18nSpy = vi.spyOn(nuxtImports, 'useI18n').mockImplementation(() => {
      throw new SyntaxError('26')
    })

    const center = useMessageCenter()
    expect(useI18nSpy).not.toHaveBeenCalled()

    center.seedConversation('42')
    expect(center.conversations.value[0]?.otherUserName).toBe('用户 42')

    nuxtImports.useNuxtApp().$i18n.setLocale('en-US')
    center.seedConversation('43')
    expect(center.conversations.value[0]?.otherUserName).toBe('User 43')

    await expect(center.recallMessage('100')).rejects.toThrow('Please sign in to send private messages')
  })

  it('allows useCheckIn to initialize and translate outside Vue setup() without calling useI18n()', async () => {
    const useI18nSpy = vi.spyOn(nuxtImports, 'useI18n').mockImplementation(() => {
      throw new SyntaxError('26')
    })

    const checkIn = useCheckIn()
    expect(useI18nSpy).not.toHaveBeenCalled()

    await expect(checkIn.signIn()).rejects.toThrow('未登录')

    nuxtImports.useNuxtApp().$i18n.setLocale('en-US')
    await expect(checkIn.signIn()).rejects.toThrow('Please sign in first')
  })

  it('falls back to translation keys when $i18n is not yet attached on nuxtApp', async () => {
    const originalI18n = nuxtImports.useNuxtApp().$i18n
    const mutableApp = nuxtImports.useNuxtApp() as { $i18n?: typeof originalI18n }
    mutableApp.$i18n = undefined
    try {
      const center = useMessageCenter()
      center.seedConversation('99')
      expect(center.conversations.value[0]?.otherUserName).toBe('user.fallbackName')

      const checkIn = useCheckIn()
      await expect(checkIn.signIn()).rejects.toThrow('common.errors.notLoggedIn')
    } finally {
      mutableApp.$i18n = originalI18n
    }
  })

  it('ensures no plugin or plugin-invoked composable calls useI18n()', () => {
    const queue = readdirSync(PLUGINS_DIR)
      .filter(name => name.endsWith('.ts'))
      .map(name => join(PLUGINS_DIR, name))
    const visited = new Set<string>()
    const offenders: string[] = []

    while (queue.length > 0) {
      const file = queue.pop()!
      if (visited.has(file)) continue
      visited.add(file)

      const source = readFileSync(file, 'utf8')
      if (/\buseI18n\s*\(/.test(source)) {
        offenders.push(relative(APP_DIR, file))
      }

      for (const specifier of collectRuntimeImports(source)) {
        const resolved = resolveLocalModule(file, specifier)
        if (resolved && resolved.startsWith(APP_DIR) && !visited.has(resolved)) {
          queue.push(resolved)
        }
      }
    }

    expect(offenders).toEqual([])
  })
})
