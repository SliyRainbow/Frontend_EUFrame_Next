import { createError, defineEventHandler, proxyRequest } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  API_PROXY_FETCH_OPTIONS,
  InvalidApiProxyPathError,
  resolveApiProxyTarget
} from '../utils/apiProxy'

/**
 * 运行时 API 反向代理中间件。
 *
 * 将白名单内的同源 API 与回调请求动态转发至 `runtimeConfig.apiProxyTarget`
 * （由环境变量 `NUXT_API_PROXY_TARGET` 在启动时注入），避免在构建期将上游地址
 * 固化进 Nitro 静态 `routeRules`。
 */
export default defineEventHandler((event) => {
  const { apiProxyTarget } = useRuntimeConfig()
  let target: string | null
  try {
    target = resolveApiProxyTarget(event.path, apiProxyTarget)
  } catch (error) {
    if (error instanceof InvalidApiProxyPathError) {
      throw createError({ statusCode: 400, statusMessage: 'Bad Request' })
    }
    throw error
  }
  if (!target) return

  return proxyRequest(event, target, { fetchOptions: API_PROXY_FETCH_OPTIONS })
})
