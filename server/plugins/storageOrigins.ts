import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime'
import { normalizeApiProxyTarget } from '../utils/apiProxy'
import {
  createBrowserPolicyPatcher,
  createStorageOrigins,
  runtimeRealtimeOrigins
} from '../utils/storageOrigins'

/**
 * 动态维护页面 CSP 的外部存储/实时通道来源（`connect-src`）与支付表单目标（`form-action`）。
 *
 * 服务启动后向后端拉取最新配置，之后按固定间隔在请求间隙后台刷新；
 * 仅更新 `nuxt-security:routeRules` 钩子交付的规则表，使后台配置变更在一分钟内对新页面生效。
 */
export default defineNitroPlugin((nitroApp) => {
  const runtimeConfig = useRuntimeConfig()
  const apiProxyTarget = normalizeApiProxyTarget(runtimeConfig.apiProxyTarget)
  const publicConfig = (runtimeConfig.public ?? {}) as { wsBase?: unknown, siteUrl?: unknown }
  const realtimeOrigins = runtimeRealtimeOrigins(publicConfig.wsBase, publicConfig.siteUrl)
  const patch = createBrowserPolicyPatcher()
  let routeRules: Record<string, unknown> | undefined

  function applyPatch() {
    if (!routeRules) return
    patch(routeRules, [...realtimeOrigins, ...storageOrigins.current()], paymentOrigins.current())
  }

  const paymentOrigins = createStorageOrigins({
    load: async () => {
      const answer = await $fetch<{ data?: { payments?: { formOrigins?: unknown } } }>(
        apiProxyTarget + '/api/v1/system/settings', { timeout: 5000 }
      )
      return answer.data?.payments?.formOrigins ?? []
    },
    onUpdate: () => { applyPatch() },
    onError: () => { console.warn('[payment-origins] Failed to refresh payment form-action origins; retaining last snapshot') }
  })
  const storageOrigins = createStorageOrigins({
    load: async () => {
      const answer = await $fetch<{ data?: { origins?: unknown } }>(
        `${apiProxyTarget}/api/v1/system/storage/origins`,
        { timeout: 5000 }
      )
      return answer?.data?.origins
    },
    onUpdate: () => { applyPatch() },
    onError: (error) => {
      console.warn(
        '[storage-origins] Failed to refresh storage connect-src origins; retaining last snapshot:',
        error instanceof Error ? error.message : error
      )
    }
  })

  nitroApp.hooks.hook('nuxt-security:routeRules', async (rules) => {
    routeRules = rules
    applyPatch()
    await Promise.all([storageOrigins.refresh(), paymentOrigins.refresh()])
  })
  nitroApp.hooks.hook('request', () => {
    storageOrigins.refreshIfDue()
    paymentOrigins.refreshIfDue()
  })
})
