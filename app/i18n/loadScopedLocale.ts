/**
 * 按需加载管理后台（`admin`）与商户平台（`merchant`）的增量语言包。
 *
 * 公共端入口（`zh-CN.ts` / `en-US.ts`）不再静态包含后台词典；进入对应后台路由或
 * 在后台页面实时切换语言时，由此模块按 `(locale, scope)` 动态导入并合并到 `$i18n`。
 *
 * - 模块级缓存动态导入 Promise，确保同一分包至多加载一次（失败时自动清除以便重试）。
 * - 实例级 WeakMap 按 `$i18n` 实例记录已合并键，兼顾客户端去重与 SSR 跨请求隔离。
 */
import type { LocaleCode } from '../types/layout'

export type ScopedLocaleScope = 'admin' | 'merchant'

export interface ScopedLocaleI18n {
  locale: { readonly value: string }
  mergeLocaleMessage: (locale: LocaleCode, message: Record<string, unknown>) => void
}

export interface ScopedLocaleNuxtApp {
  $i18n?: ScopedLocaleI18n
}

type ScopedLocaleModule = { default: Record<string, unknown> }

const SCOPED_LOCALE_LOADERS: Record<LocaleCode, Record<ScopedLocaleScope, () => Promise<ScopedLocaleModule>>> = {
  'zh-CN': {
    admin: () => import('./locales/zh-CN/admin'),
    merchant: () => import('./locales/zh-CN/merchant')
  },
  'en-US': {
    admin: () => import('./locales/en-US/admin'),
    merchant: () => import('./locales/en-US/merchant')
  }
}

const moduleCache = new Map<string, Promise<Record<string, unknown>>>()
const mergedByI18n = new WeakMap<object, Map<string, Promise<void>>>()

export function normalizeScopedLocale(locale: string | null | undefined): LocaleCode {
  if (locale && locale.toLowerCase().startsWith('en')) return 'en-US'
  return 'zh-CN'
}

export function resolveScopedLocaleForPath(path: string): ScopedLocaleScope | null {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin'
  if (path === '/merchant' || path.startsWith('/merchant/')) return 'merchant'
  return null
}

function loadScopedMessages(locale: LocaleCode, scope: ScopedLocaleScope): Promise<Record<string, unknown>> {
  const key = `${locale}:${scope}`
  const cached = moduleCache.get(key)
  if (cached) return cached

  const pending = SCOPED_LOCALE_LOADERS[locale][scope]()
    .then(mod => mod.default)
    .catch((error) => {
      moduleCache.delete(key)
      throw error
    })
  moduleCache.set(key, pending)
  return pending
}

export async function loadScopedLocale(
  nuxtApp: ScopedLocaleNuxtApp | undefined,
  scope: ScopedLocaleScope,
  localeOverride?: string
): Promise<void> {
  const i18n = nuxtApp?.$i18n
  if (!i18n || typeof i18n.mergeLocaleMessage !== 'function') return

  const locale = normalizeScopedLocale(localeOverride ?? i18n.locale?.value)
  const key = `${locale}:${scope}`

  let merged = mergedByI18n.get(i18n)
  if (!merged) {
    merged = new Map<string, Promise<void>>()
    mergedByI18n.set(i18n, merged)
  }

  const existing = merged.get(key)
  if (existing) {
    await existing
    return
  }

  const task = loadScopedMessages(locale, scope)
    .then((messages) => {
      i18n.mergeLocaleMessage(locale, messages)
    })
    .catch((error) => {
      merged.delete(key)
      throw error
    })

  merged.set(key, task)
  await task
}
