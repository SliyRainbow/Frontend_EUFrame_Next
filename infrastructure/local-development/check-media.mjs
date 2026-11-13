import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'

const origin = 'http://localhost:3600'
const gateway = 'https://file.eqmemory.cn'
const checks = {}
const observations = []
let browser
let stage = 'arguments'

function requireResult(condition, name) {
  checks[name] = condition ? 'passed' : 'failed'
  if (!condition) throw new Error(name)
}

async function imageResult(page, pathname) {
  return page.evaluate(path => new Promise((resolve) => {
    const image = new Image()
    const timer = setTimeout(() => { image.remove(); resolve(false) }, 15000)
    image.onload = () => { clearTimeout(timer); image.remove(); resolve(image.naturalWidth > 0) }
    image.onerror = () => { clearTimeout(timer); image.remove(); resolve(false) }
    image.src = path
    document.body.append(image)
  }), pathname)
}

try {
  const { values } = parseArgs({ options: {
    'asset-id': { type: 'string' },
    'browser-channel': { type: 'string' }
  } })
  if (!/^\d+$/.test(values['asset-id'] || '')) {
    throw new Error('Provide a public media asset ID with --asset-id=<ID>')
  }
  const pathname = `/api/content/media-assets/${values['asset-id']}/content`
  stage = 'browser-launch'
  browser = await chromium.launch({ headless: true, channel: values['browser-channel'] })
  const context = await browser.newContext()
  const page = await context.newPage()
  let sawMediaRedirect = false
  let mediaGatewayPath
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.origin === gateway && url.pathname === mediaGatewayPath) {
      observations.push({ method: response.request().method(), status: response.status(),
        contentRange: response.headers()['content-range'] || null })
    }
    if (url.origin === origin && url.pathname === pathname && response.status() === 307) {
      const location = response.headers().location
      sawMediaRedirect ||= Boolean(location && new URL(location, origin).origin === gateway)
      if (location) mediaGatewayPath = new URL(location, origin).pathname
    }
  })

  stage = 'local-page'
  const document = await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 })
  requireResult(document?.ok(), 'localPage')
  stage = 'media-head'
  const head = await page.evaluate(async (path) => {
    const response = await fetch(path, { method: 'HEAD', credentials: 'include' })
    return { status: response.status, url: response.url, etag: response.headers.get('ETag'),
      length: response.headers.get('Content-Length'), cache: response.headers.get('Cache-Control'),
      type: response.headers.get('Content-Type') }
  }, pathname)
  requireResult(head.status === 200 && Number(head.length) > 31 && Boolean(head.etag), 'mediaHead')
  requireResult(new URL(head.url).origin === gateway && new URL(head.url).pathname.startsWith('/v2/o/'), 'gatewayDelivery')
  requireResult(sawMediaRedirect, 'proxyPreserves307')
  requireResult(head.cache === 'private, no-store', 'developmentCachePolicy')

  stage = 'media-range'
  const range = await page.evaluate(async ({ path, etag }) => {
    const response = await fetch(path, { credentials: 'include', headers: { Range: 'bytes=0-31', 'If-Range': etag } })
    return { status: response.status, bytes: (await response.arrayBuffer()).byteLength,
      range: response.headers.get('Content-Range') }
  }, { path: pathname, etag: head.etag })
  observations.push({ step: 'range-result', ...range })
  requireResult(range.status === 206 && range.bytes === 32 && /^bytes 0-31\//.test(range.range || ''), 'rangeAndPreflight')
  if (head.type?.startsWith('image/')) {
    stage = 'image-render'
    requireResult(await imageResult(page, pathname), 'imageRender')
  }
  requireResult(!(await context.cookies(gateway)).some(cookie => cookie.name === 'euframe_media'), 'noMediaCookieRequired')

  stage = 'invalid-signature'
  const invalid = new URL(head.url)
  const signature = invalid.searchParams.get('s')
  if (!signature) throw new Error('Expected a signed gateway URL')
  invalid.searchParams.set('s', (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1))
  const invalidStatus = await page.evaluate(async (url) => {
    const response = await fetch(url, { method: 'HEAD', credentials: 'include' })
    return response.status
  }, invalid.href)
  requireResult(invalidStatus === 403, 'invalidSignatureRefused')

  stage = 'direct-navigation'
  const directPage = await context.newPage()
  const direct = await directPage.goto(head.url, { waitUntil: 'domcontentloaded' })
  requireResult(direct?.status() === 403, 'directNavigationRefused')
  await directPage.close()

  if (head.type?.startsWith('image/')) {
    stage = 'wrong-origin'
    const otherPage = await page.goto('http://127.0.0.1:3600', { waitUntil: 'domcontentloaded', timeout: 60000 })
    requireResult(otherPage?.ok() && new URL(page.url()).origin === 'http://127.0.0.1:3600', 'otherOriginPage')
    requireResult(!await imageResult(page, pathname), 'otherOriginRefused')
  }
  process.stdout.write(`${JSON.stringify({ passed: true, origin, checks, observations }, null, 2)}\n`)
} catch (error) {
  // Keep signed resource URLs, response bodies and browser credentials out of terminal output.
  console.error(JSON.stringify({ passed: false, stage, checks, observations,
    error: error instanceof Error ? error.name : 'Error',
    help: 'See infrastructure/local-development/LOCALHOST.md for setup and failure checks.' }, null, 2))
  process.exitCode = 1
} finally {
  await browser?.close()
}
