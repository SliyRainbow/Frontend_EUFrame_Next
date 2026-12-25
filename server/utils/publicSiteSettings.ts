import type { H3Event } from 'h3'
import { getRequestURL } from 'h3'
import { resolveSiteOrigin } from '../../app/utils/siteUrl'

export interface ServerPublicSettingsSnapshot {
  siteUrl: string
  modules: Record<string, boolean>
}

let cachedSnapshot: { expiresAt: number, value: ServerPublicSettingsSnapshot } | null = null

/**
 * 服务端路由（robots.txt / sitemap.xml）轻量读取后台公开设置：
 * 优先采用站长在后台 `site_basic.siteUrl` 中配置的正式域名与 `feature_modules` 开关，
 * 后端暂不可达时平滑回退到 `NUXT_PUBLIC_SITE_URL` 与默认全开策略。
 */
export async function readServerPublicSettings(event: H3Event): Promise<{
  origin: string
  modules: Record<string, boolean>
}> {
  const config = useRuntimeConfig(event)
  const now = Date.now()
  let snapshot = cachedSnapshot && cachedSnapshot.expiresAt > now ? cachedSnapshot.value : null

  if (!snapshot) {
    const proxyTarget = String(config.apiProxyTarget || '').replace(/\/$/, '')
    if (proxyTarget) {
      try {
        const res = await fetch(`${proxyTarget}/api/v1/system/settings`, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(1500)
        })
        if (res.ok) {
          const payload = await res.json() as {
            data?: {
              site?: { siteUrl?: unknown }
              modules?: Record<string, unknown>
            }
          }
          const rawModules = payload?.data?.modules ?? {}
          const modules: Record<string, boolean> = {}
          for (const [k, v] of Object.entries(rawModules)) {
            if (typeof v === 'boolean') modules[k] = v
          }
          snapshot = {
            siteUrl: typeof payload?.data?.site?.siteUrl === 'string' ? payload.data.site.siteUrl.trim() : '',
            modules
          }
          cachedSnapshot = { expiresAt: now + 30_000, value: snapshot }
        }
      } catch {
        // Fall back to runtimeConfig when backend is unreachable during standalone rendering.
      }
    }
  }

  const configuredUrl = snapshot?.siteUrl || String(config.public.siteUrl || '')
  const origin = resolveSiteOrigin({
    configured: configuredUrl,
    requestUrl: getRequestURL(event),
    dev: import.meta.dev
  })

  return {
    origin,
    modules: snapshot?.modules ?? {}
  }
}
