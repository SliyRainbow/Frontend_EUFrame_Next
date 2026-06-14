/**
 * 公开站点设置组合式。
 *
 * 把后端 GET /api/system/settings 的结果缓存进 useState，供全站消费：
 *   - 功能模块开关 → 前台导航显隐（见 AppShell）
 *   - 站点基础信息 → 页脚版权 / 备案、文档标题
 *   - 公告 / 维护提示
 *
 * 容错优先：拉取失败时回退到 defaultPublicSettings()（与后端默认值一致），
 * 保证即便后端未配置 / 暂时不可达，前台也不致白屏或误隐藏模块。
 */
import { computed } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import type { PublicSiteSettings } from '../../config/system-settings-schema'
import { fetchPublicSiteSettings } from '../../services/system/site-settings'

export function defaultPublicSettings(): PublicSiteSettings {
  return {
    site: {
      siteName: 'EUFrame',
      siteUrl: '',
      logoUrl: '',
      faviconUrl: '',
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
      search: true
    },
    registration: {
      allowRegistration: true,
      requireEmailVerification: false,
      allowGuestBrowse: true
    },
    content: {
      allowComments: true,
      allowDanmaku: true
    },
    announcement: {
      maintenanceMode: false,
      maintenanceNotice: '',
      announcementEnabled: false,
      announcementText: '',
      announcementLevel: 'info'
    }
  }
}

export function useSiteSettings() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const settings = useState<PublicSiteSettings>('site-settings', defaultPublicSettings)
  const loaded = useState<boolean>('site-settings-loaded', () => false)
  const pending = useState<boolean>('site-settings-pending', () => false)

  async function load() {
    pending.value = true
    try {
      settings.value = await fetchPublicSiteSettings({ apiBase })
      loaded.value = true
    } catch {
      // 容错：保留默认值，标记已尝试，避免反复请求拖慢首屏。
      loaded.value = true
    } finally {
      pending.value = false
    }
  }

  /** 仅在尚未加载时拉取一次（多处调用安全）。 */
  async function ensureLoaded() {
    if (loaded.value || pending.value) return
    await load()
  }

  const site = computed(() => settings.value.site)
  const modules = computed(() => settings.value.modules)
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
    site,
    modules,
    announcement,
    load,
    ensureLoaded,
    isModuleEnabled
  }
}
