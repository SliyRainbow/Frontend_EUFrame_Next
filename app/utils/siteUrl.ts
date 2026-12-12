const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export interface SiteUrlResolutionOptions {
  configured?: string | null
  requestUrl?: URL | null
  dev?: boolean
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

export function resolveSiteOrigin(options: SiteUrlResolutionOptions): string {
  const configured = normalizeOrigin(options.configured)
  if (configured) return configured

  const request = options.requestUrl
  if (options.dev && request && LOCAL_HOSTS.has(request.hostname)) {
    return request.origin
  }

  throw new Error('NUXT_PUBLIC_SITE_URL must be an absolute http(s) URL outside localhost development')
}

export function resolveSiteUrl(origin: string, pathname: string): string {
  const safePath = pathname.startsWith('/') ? pathname : `/${pathname}`
  return new URL(safePath, `${origin}/`).toString()
}
