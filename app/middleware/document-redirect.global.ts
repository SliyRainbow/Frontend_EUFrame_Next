import { defineNuxtRouteMiddleware, navigateTo, useRequestFetch, useRuntimeConfig } from '#imports'
import { resolveDocumentRoute } from '../features/content/api/documentation'
import type { Fetcher } from '../services/http'

const LEGACY_DOC_ROUTE_RE = /^\/(?:literature\/(\d+)(?:\/chapters\/\d+)?|(\d+)\.html)\/?$/
const MAX_CACHE_ENTRIES = 256
const clientResolvedCache = new Map<string, string | null>()

/**
 * 解析历史帮助文档文章的永久重定向别名：
 * 现代 64 位雪花作品 ID（>= 16 位）直接短路跳过，客户端对解析结果做有界记忆化，避免小说翻章时产生串行网络往返。
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const match = LEGACY_DOC_ROUTE_RE.exec(to.path)
  if (!match) return
  const primaryId = match[1] ?? match[2] ?? ''
  if (primaryId.length >= 16) return

  const normalizedPath = to.path.replace(/\/$/, '')
  if (import.meta.client && clientResolvedCache.has(normalizedPath)) {
    const cached = clientResolvedCache.get(normalizedPath)
    if (cached?.startsWith('/docs/')) return navigateTo(cached, { redirectCode: 301, replace: true })
    return
  }

  const path = await resolveDocumentRoute(normalizedPath, {
    apiBase: useRuntimeConfig().public.apiBase as string | undefined,
    fetcher: import.meta.server ? useRequestFetch() as Fetcher : undefined
  }).catch(() => null)

  if (import.meta.client) {
    if (clientResolvedCache.size >= MAX_CACHE_ENTRIES) {
      clientResolvedCache.clear()
    }
    clientResolvedCache.set(normalizedPath, path)
  }

  if (path?.startsWith('/docs/')) return navigateTo(path, { redirectCode: 301, replace: true })
})
