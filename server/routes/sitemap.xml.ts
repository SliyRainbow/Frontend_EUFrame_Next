import { defineEventHandler, setHeader } from 'h3'
import { resolveSiteOrigin, resolveSiteUrl } from '../../app/utils/site-url'

const PUBLIC_PATHS = [
  '/',
  '/video',
  '/music',
  '/music/explore/latest',
  '/music/explore/popular',
  '/gallery',
  '/literature',
  '/games',
  '/market',
  '/community',
  '/docs'
] as const

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, character => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  })[character]!)
}

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const origin = resolveSiteOrigin({
    configured: config.public.siteUrl,
    dev: import.meta.dev
  })
  const urls = PUBLIC_PATHS
    .map(path => `  <url><loc>${escapeXml(resolveSiteUrl(origin, path))}</loc></url>`)
    .join('\n')

  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
})
