/**
 * 公开站点设置组合式。
 *
 * 把后端 GET /api/v1/system/settings 的结果缓存进 useState，供全站消费：
 *   - 功能模块开关 → 前台导航显隐（见 AppShell）
 *   - 站点基础信息 → 页脚版权 / 备案、文档标题
 *   - 公告 / 维护提示
 *
 * 容错优先：拉取失败时回退到 defaultPublicSettings()（与后端默认值一致），
 * 保证即便后端未配置 / 暂时不可达，前台也不致白屏或误隐藏模块。
 */
import { computed, toRaw } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import { isRechargeAmount } from '../../features/commerce/model/rechargeSettings'
import type { PublicSiteSettings } from '../../types/system'
import { fetchPublicSiteSettings } from '../../features/system/api/siteSettings'
import { toErrorMessage } from '../../utils/errorMessage'
import { isSsrCacheRuntime, normalizeApiBaseKey, ssrPublicCache } from '../../utils/ssrPublicCache'
import { defaultUploadRules, normalizeUploadRules } from '../../utils/uploadPolicy'
import { normalizeSiteQuotes } from '../../features/system/model/siteQuotes'

const normalizedSettingsObjects = new WeakSet<object>()

function markNormalizedSettings(settings: PublicSiteSettings): PublicSiteSettings {
  normalizedSettingsObjects.add(settings)
  return settings
}

function isNormalizedSettings(value: unknown): value is PublicSiteSettings {
  return value !== null && typeof value === 'object' && normalizedSettingsObjects.has(toRaw(value))
}

export function defaultPublicSettings(): PublicSiteSettings {
  return markNormalizedSettings({
    quotes: { enabled: false, entries: [] },
    recharge: { presetAmounts: [], notice: '' },
    site: {
      siteName: 'EUFrame',
      siteUrl: '',
      logoUrl: '',
      faviconUrl: '',
      homeHeroUrl: '',
      authBannerUrl: '',
      ogImageUrl: '',
      mascotName: '',
      slogan: '',
      description: '',
      keywords: '',
      icpBeian: '',
      policeBeian: '',
      copyright: '',
      contactEmail: ''
    },
    modules: {
      video: true,
      music: true,
      gallery: true,
      literature: true,
      games: true,
      community: true,
      market: true,
      search: true,
      mascot: true,
      checkin: true,
      contentPass: true,
      decorations: true,
      userTheme: true,
      messages: true
    },
    registration: {
      allowRegistration: true,
      requireEmailVerification: false,
      allowGuestBrowse: true,
      allowChangeUsername: true,
      enableProfileRace: true,
      usernameMinLength: 3,
      passwordMinLength: 8,
      mailAvailable: false
    },
    content: {
      allowComments: false,
      commentRequireReview: false,
      allowDanmaku: true,
      requireReviewBeforePublish: true,
      downloadLinkHosts: []
    },
    community: {
      allowNewThreads: true,
      threadRequireReview: false,
      allowGuestView: true,
      dailyPostLimit: 0,
      minLevelToPost: 0
    },
    oauth: { qqEnabled: false },
    upload: defaultUploadRules(),
    announcement: {
      maintenanceMode: false,
      maintenanceNotice: '',
      announcementEnabled: false,
      announcementText: '',
      announcementLevel: 'info'
    }
  })
}

function recordSection(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

/**
 * Normalize every public-settings section independently. This protects both SSR-hydrated
 * state and fresh API payloads from older backends that omit newly-added sections, or
 * return null/empty values. OAuth is intentionally fail-closed: only literal true enables QQ.
 */
export function normalizePublicSettings(value: unknown): PublicSiteSettings {
  const defaults = defaultPublicSettings()
  const source = recordSection(value)
  const oauth = recordSection(source.oauth)
  const registration = recordSection(source.registration)
  const content = recordSection(source.content)
  const community = recordSection(source.community)
  const quotes = recordSection(source.quotes)
  const recharge = recordSection(source.recharge)

  return markNormalizedSettings({
    recharge: {
      presetAmounts: Array.isArray(recharge.presetAmounts)
        ? recharge.presetAmounts.filter((amount): amount is string => typeof amount === 'string' && isRechargeAmount(amount))
        : [],
      notice: typeof recharge.notice === 'string' ? recharge.notice : ''
    },
    quotes: { enabled: quotes.enabled === true, entries: normalizeSiteQuotes(quotes.entries) },
    site: { ...defaults.site, ...recordSection(source.site) },
    modules: { ...defaults.modules, ...recordSection(source.modules) },
    registration: {
      ...defaults.registration,
      ...registration,
      allowRegistration: registration.allowRegistration === undefined
        ? defaults.registration.allowRegistration
        : registration.allowRegistration !== false,
      requireEmailVerification: registration.requireEmailVerification === true,
      allowGuestBrowse: registration.allowGuestBrowse === undefined
        ? defaults.registration.allowGuestBrowse
        : registration.allowGuestBrowse !== false,
      allowChangeUsername: registration.allowChangeUsername === undefined
        ? defaults.registration.allowChangeUsername
        : registration.allowChangeUsername !== false,
      enableProfileRace: registration.enableProfileRace === undefined
        ? defaults.registration.enableProfileRace
        : registration.enableProfileRace !== false,
      usernameMinLength: clampInt(registration.usernameMinLength, 3, 20, defaults.registration.usernameMinLength),
      passwordMinLength: clampInt(registration.passwordMinLength, 6, 32, defaults.registration.passwordMinLength),
      mailAvailable: registration.mailAvailable === true
    },
    content: {
      allowComments: content.allowComments === undefined
        ? defaults.content.allowComments
        : content.allowComments === true,
      commentRequireReview: content.commentRequireReview === true,
      allowDanmaku: content.allowDanmaku === undefined
        ? defaults.content.allowDanmaku
        : content.allowDanmaku === true,
      // 缺省按要审核处理：说错成「直接发布」比说错成「要审核」更糟
      requireReviewBeforePublish: content.requireReviewBeforePublish !== false,
      downloadLinkHosts: Array.isArray(content.downloadLinkHosts)
        ? content.downloadLinkHosts.filter((host): host is string => typeof host === 'string' && host.length > 0)
        : defaults.content.downloadLinkHosts
    },
    community: {
      allowNewThreads: community.allowNewThreads === undefined
        ? defaults.community.allowNewThreads
        : community.allowNewThreads !== false,
      threadRequireReview: community.threadRequireReview === true,
      allowGuestView: community.allowGuestView === undefined
        ? defaults.community.allowGuestView
        : community.allowGuestView !== false,
      dailyPostLimit: clampInt(community.dailyPostLimit, 0, 10000, defaults.community.dailyPostLimit),
      minLevelToPost: clampInt(community.minLevelToPost, 0, 100, defaults.community.minLevelToPost)
    },
    oauth: { qqEnabled: oauth.qqEnabled === true },
    upload: normalizeUploadRules(source.upload),
    announcement: { ...defaults.announcement, ...recordSection(source.announcement) }
  } as PublicSiteSettings)
}

const activeRequests = new WeakMap<object, Promise<void>>()

const SETTINGS_CHANNEL = 'euframe-site-settings'
const SETTINGS_STORAGE_KEY = 'euframe:site-settings-changed'
const seenChangeIds = new Set<string>()
let sharedChannel: BroadcastChannel | null = null

type SiteSettingsChangeMessage = {
  type: 'site-settings-changed'
  id: string
  changedAt: number
}

function isSiteSettingsChangeMessage(value: unknown): value is SiteSettingsChangeMessage {
  if (!value || typeof value !== 'object') return false
  const message = value as Partial<SiteSettingsChangeMessage>
  return message.type === 'site-settings-changed'
    && typeof message.id === 'string'
    && typeof message.changedAt === 'number'
}

function rememberChange(id: string): boolean {
  if (seenChangeIds.has(id)) return false
  seenChangeIds.add(id)
  if (seenChangeIds.size > 100) {
    const oldest = seenChangeIds.values().next().value
    if (oldest) seenChangeIds.delete(oldest)
  }
  return true
}

function browserChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null
  sharedChannel ??= new BroadcastChannel(SETTINGS_CHANNEL)
  return sharedChannel
}

/** 通知当前页面及其它标签页公开设置已变化；SSR 和禁用存储的浏览器中安全降级。 */
export function broadcastSiteSettingsChanged() {
  if (typeof window === 'undefined') return
  const message: SiteSettingsChangeMessage = {
    type: 'site-settings-changed',
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    changedAt: Date.now()
  }
  browserChannel()?.postMessage(message)
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(message))
  } catch (_err) {
    // 隐私模式或存储被禁用时，BroadcastChannel / 当前页事件仍可工作。
  }
}

/** 订阅设置变更。BroadcastChannel 与 storage 双通道收到同一消息时按 id 去重。 */
export function onSiteSettingsChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const accept = (value: unknown) => {
    if (!isSiteSettingsChangeMessage(value) || !rememberChange(value.id)) return
    listener()
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SETTINGS_STORAGE_KEY || !event.newValue) return
    try { accept(JSON.parse(event.newValue)) } catch (_err) { /* 忽略其它脚本写入的无效值。 */ }
  }
  const onChannel = (event: MessageEvent) => accept(event.data)
  const channel = browserChannel()
  window.addEventListener('storage', onStorage)
  channel?.addEventListener('message', onChannel)
  return () => {
    window.removeEventListener('storage', onStorage)
    channel?.removeEventListener('message', onChannel)
  }
}

function siteSettingsCacheKey(apiBase?: string): string {
  return `site-settings:${normalizeApiBaseKey(apiBase)}`
}

export function useSiteSettings() {
  const stateKey = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const settings = useState<PublicSiteSettings>('site-settings', defaultPublicSettings)
  const loaded = useState<boolean>('site-settings-loaded', () => false)
  const pending = useState<boolean>('site-settings-pending', () => false)
  const error = useState<string | null>('site-settings-error', () => null)
  const invalidated = useState<boolean>('site-settings-invalidated', () => false)

  // useState may already contain an SSR payload or state created by an older application
  // version. Normalize synchronously before any component reads nested sections.
  if (!isNormalizedSettings(settings.value)) {
    settings.value = normalizePublicSettings(settings.value)
  }

  // 多个组件可能同时 ensureLoaded/refresh。共享同一 promise，避免 pending 时调用者提前返回，
  // 让 SSR 顶层 await 真正等待正在进行的请求。
  async function load(options?: { silent?: boolean }) {
    const existing = activeRequests.get(stateKey)
    if (existing) return existing
    const showPending = !options?.silent || !loaded.value
    const bypassServerCache = invalidated.value
    const request = (async () => {
      if (showPending) pending.value = true
      error.value = null
      try {
        const rawSettings = isSsrCacheRuntime()
          ? await ssrPublicCache.getOrLoad(
              siteSettingsCacheKey(apiBase),
              () => fetchPublicSiteSettings({ apiBase }),
              { bypassCache: bypassServerCache }
            )
          : await fetchPublicSiteSettings({ apiBase })
        settings.value = normalizePublicSettings(rawSettings)
        loaded.value = true
        invalidated.value = false
      } catch (err) {
        // 失败保留上一次成功值/默认值，但不标记 loaded，确保 ensureLoaded 后续可重试。
        error.value = toErrorMessage(err, 'api.system.fetchPublicSiteSettings')
        if (!loaded.value) loaded.value = false
      } finally {
        if (showPending) pending.value = false
        activeRequests.delete(stateKey)
      }
    })()
    activeRequests.set(stateKey, request)
    return request
  }

  async function refresh(options?: { silent?: boolean }) {
    invalidated.value = true
    await load(options)
  }

  function invalidate() {
    invalidated.value = true
    loaded.value = false
    if (isSsrCacheRuntime()) {
      ssrPublicCache.delete(siteSettingsCacheKey(apiBase))
    }
  }

  /** 尚未成功加载或已失效时拉取；失败不会永久冻结。 */
  async function ensureLoaded() {
    if (loaded.value && !invalidated.value) return
    await load()
  }

  const site = computed(() => settings.value.site)
  const modules = computed(() => settings.value.modules)
  const community = computed(() => settings.value.community)
  const announcement = computed(() => settings.value.announcement)

  /** 某功能模块是否启用（未知 key 默认视为启用，避免误隐藏）。 */
  function isModuleEnabled(key: string): boolean {
    const mods = settings.value.modules as Record<string, boolean>
    return mods[key] !== false
  }

  return {
    settings,
    loaded,
    pending,
    error,
    invalidated,
    site,
    modules,
    community,
    announcement,
    load,
    refresh,
    invalidate,
    ensureLoaded,
    isModuleEnabled
  }
}
