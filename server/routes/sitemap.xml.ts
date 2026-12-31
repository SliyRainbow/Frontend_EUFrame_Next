import { defineEventHandler, setHeader } from 'h3'
import { resolveSiteUrl } from '../../app/utils/siteUrl'
import { readServerPublicSettings } from '../utils/publicSiteSettings'

const PUBLIC_PATHS: ReadonlyArray<{ path: string, module?: string }> = [
  { path: '/' },
  { path: '/video', module: 'video' },
  { path: '/music', module: 'music' },
  { path: '/music/explore/latest', module: 'music' },
  { path: '/music/explore/popular', module: 'music' },
  { path: '/gallery', module: 'gallery' },
  { path: '/literature', module: 'literature' },
  { path: '/games', module: 'games' },
  { path: '/market', module: 'market' },
  { path: '/community', module: 'community' },
  { path: '/docs' }
]

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, character => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '\'': '&apos;',
    '"': '&quot;'
  })[character]!)
}

export default defineEventHandler(async (event) => {
  const { origin, modules } = await readServerPublicSettings(event)
  const urls = PUBLIC_PATHS
    .filter(entry => !entry.module || modules[entry.module] !== false)
    .map(entry => `  <url><loc>${escapeXml(resolveSiteUrl(origin, entry.path))}</loc></url>`)
    .join('\n')

  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
})
