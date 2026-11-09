import { defineNuxtRouteMiddleware, navigateTo, useRequestFetch, useRuntimeConfig } from '#imports'
import { resolveDocumentRoute } from '../features/content/api/documentation'
import type { Fetcher } from '../services/http'

/** Resolve permanent document aliases before retired article pages request their content. */
export default defineNuxtRouteMiddleware(async (to) => {
  if (!/^\/(?:literature\/\d+(?:\/chapters\/\d+)?|\d+\.html)\/?$/.test(to.path)) return
  const path = await resolveDocumentRoute(to.path.replace(/\/$/, ''), {
    apiBase: useRuntimeConfig().public.apiBase as string | undefined,
    fetcher: import.meta.server ? useRequestFetch() as Fetcher : undefined
  }).catch(() => null)
  if (path?.startsWith('/docs/')) return navigateTo(path, { redirectCode: 301, replace: true })
})
