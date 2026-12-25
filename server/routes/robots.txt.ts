import { defineEventHandler, setHeader } from 'h3'
import { resolveSiteUrl } from '../../app/utils/siteUrl'
import { readServerPublicSettings } from '../utils/publicSiteSettings'

export default defineEventHandler(async (event) => {
  const { origin } = await readServerPublicSettings(event)
  const sitemapUrl = resolveSiteUrl(origin, '/sitemap.xml')

  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=3600')

  return [
    'User-Agent: *',
    'Allow: /',
    '',
    'Disallow: /account',
    'Disallow: /messages',
    'Disallow: /admin',
    'Disallow: /auth',
    'Disallow: /setup',
    '',
    `Sitemap: ${sitemapUrl}`,
    ''
  ].join('\n')
})
