import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime'
import { createBrowserPolicyPatcher, createStorageOrigins } from '../utils/storage-origins'

/**
 * 页面 CSP connect-src 的存储来源（媒体网关、对象存储）：启动后向后端要，之后每分钟刷新一次。
 *
 * 只改 nuxt-security 的规则表（它的运行时钩子 nuxt-security:routeRules 交出来的那份）：每个请求开头它从规则表
 * 复制一份给本次响应，所以刷新落在请求之间，后台改了存储位置，一分钟内的新页面就带上新来源。
 */
export default defineNitroPlugin((nitroApp) => {
  const { apiProxyTarget } = useRuntimeConfig()
  const patch = createBrowserPolicyPatcher()
  let routeRules: Record<string, unknown> | undefined

  const paymentOrigins = createStorageOrigins({
    load: async () => {
      const answer = await $fetch<{ data?: { payments?: { formOrigins?: unknown } } }>(
        apiProxyTarget + '/api/v1/system/settings', { timeout: 5000 }
      )
      return answer.data?.payments?.formOrigins ?? []
    },
    onUpdate: (origins) => { if (routeRules) patch(routeRules, storageOrigins.current(), origins) },
    onError: () => { console.warn('[payment-origins] Payment destinations could not be refreshed') }
  })
  const storageOrigins = createStorageOrigins({
    load: async () => {
      const answer = await $fetch<{ data?: { origins?: unknown } }>(
        `${apiProxyTarget}/api/v1/system/storage/origins`,
        { timeout: 5000 }
      )
      return answer?.data?.origins
    },
    onUpdate: (origins) => {
      if (routeRules) patch(routeRules, origins, paymentOrigins.current())
    },
    onError: (error) => {
      console.warn('[storage-origins] 读不到存储来源，页面 CSP 先沿用上次的：', error instanceof Error ? error.message : error)
    }
  })

  nitroApp.hooks.hook('nuxt-security:routeRules', async (rules) => {
    routeRules = rules
    patch(rules, storageOrigins.current(), paymentOrigins.current())
    await Promise.all([storageOrigins.refresh(), paymentOrigins.refresh()])
  })
  nitroApp.hooks.hook('request', () => {
    storageOrigins.refreshIfDue()
    paymentOrigins.refreshIfDue()
  })
})
