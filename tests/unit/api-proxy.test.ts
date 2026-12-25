import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  API_PROXY_FETCH_OPTIONS,
  InvalidApiProxyPathError,
  isWhitelistedApiPath,
  normalizeApiProxyTarget,
  resolveApiProxyTarget
} from '../../server/utils/apiProxy'

const runtime = vi.hoisted(() => ({ config: { apiProxyTarget: 'http://127.0.0.1:21011' } as Record<string, unknown> }))
const proxyRequestMock = vi.hoisted(() => vi.fn(async () => 'proxied'))

vi.mock('nitropack/runtime', () => ({
  useRuntimeConfig: () => runtime.config
}))

vi.mock('h3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('h3')>()
  return {
    ...actual,
    proxyRequest: proxyRequestMock
  }
})

describe('normalizeApiProxyTarget', () => {
  it('accepts absolute http(s) targets and strips trailing slashes', () => {
    expect(normalizeApiProxyTarget('http://127.0.0.1:21011/')).toBe('http://127.0.0.1:21011')
    expect(normalizeApiProxyTarget(' http://euframe-backend:21011/// ')).toBe('http://euframe-backend:21011')
    expect(normalizeApiProxyTarget('https://internal.euframe.local:8443')).toBe('https://internal.euframe.local:8443')
  })

  it('rejects missing, non-http(s), or ambiguous targets', () => {
    for (const invalid of ['', '   ', null, undefined, 'ftp://backend:21', 'http://user:pass@backend:8080', 'http://backend:8080?x=1', 'http://backend:8080#frag', '/relative']) {
      expect(() => normalizeApiProxyTarget(invalid)).toThrow()
    }
  })
})

describe('resolveApiProxyTarget', () => {
  it('forwards whitelisted prefixes and exact protocol callbacks with raw query preserved', () => {
    const target = 'http://euframe-backend:21011'
    expect(resolveApiProxyTarget('/api/v1', target)).toBe('http://euframe-backend:21011/api/v1')
    expect(resolveApiProxyTarget('/api/v1/content/taxonomy?activeOnly=true', target))
      .toBe('http://euframe-backend:21011/api/v1/content/taxonomy?activeOnly=true')
    expect(resolveApiProxyTarget('/api/v1/media/42/content?variant=thumb', target))
      .toBe('http://euframe-backend:21011/api/v1/media/42/content?variant=thumb')
    expect(resolveApiProxyTarget('/api/oauth', target)).toBe('http://euframe-backend:21011/api/oauth')
    expect(resolveApiProxyTarget('/api/oauth/token', target)).toBe('http://euframe-backend:21011/api/oauth/token')
    expect(resolveApiProxyTarget('/oauth/qq/callback?code=abc&state=1%2B2', target))
      .toBe('http://euframe-backend:21011/oauth/qq/callback?code=abc&state=1%2B2')
    expect(resolveApiProxyTarget('/api/commerce/payments/epay/notify?money=1.00&sign=a%2Bb', target))
      .toBe('http://euframe-backend:21011/api/commerce/payments/epay/notify?money=1.00&sign=a%2Bb')
    // UTF-8 percent-encoded path segments stay intact
    expect(resolveApiProxyTarget('/api/v1/content/tags/%E5%B0%8F%E9%A9%AC', target))
      .toBe('http://euframe-backend:21011/api/v1/content/tags/%E5%B0%8F%E9%A9%AC')
  })

  it('dynamically reflects runtime target changes without rebuild', () => {
    expect(resolveApiProxyTarget('/api/v1/system/settings', 'http://127.0.0.1:21011'))
      .toBe('http://127.0.0.1:21011/api/v1/system/settings')
    expect(resolveApiProxyTarget('/api/v1/system/settings', 'http://euframe-backend:21011/'))
      .toBe('http://euframe-backend:21011/api/v1/system/settings')
  })

  it('passes through non-whitelisted pages, Nuxt internal routes, and legacy auth paths', () => {
    const nonProxied = [
      '/',
      '/video',
      '/api/_nuxt_icon/lucide.json',
      '/api/auth/login',
      '/api/auth/qq/callback',
      '/oauth/qq/callback/extra',
      '/api/commerce/payments/epay/notify/extra',
      '/api/v10/other',
      '/actuator/health'
    ]
    for (const path of nonProxied) {
      expect(resolveApiProxyTarget(path, 'http://euframe-backend:21011')).toBeNull()
      expect(isWhitelistedApiPath(path)).toBe(false)
    }
  })

  it('blocks path traversal, cross-prefix escape, backslashes, and excessive percent-encoding', () => {
    const attacks = [
      '/api/v1/../../actuator/env',
      '/api/v1/..;/..;/actuator/env',
      '/api/v1/%2e%2e%3b/%2e%2e%3b/actuator/env',
      '/api/v1/%2e%2e%253b/actuator/env',
      '/api/v1/articles;jsessionid=123',
      '/api/v1/%2e%2e/%2e%2e/actuator/env',
      '/api/v1/%252e%252e/%252e%252e/actuator/env',
      '/api/v1/..%2f..%2factuator/env',
      '/api/v1/..%5c..%5cactuator/env',
      '/api/v1/foo/../../oauth/token',
      '/api/v1/foo\\..\\..\\actuator',
      '/api/v1/test%00.json',
      '/api/v1/%2525252525252525252e'
    ]
    for (const attack of attacks) {
      expect(isWhitelistedApiPath(attack)).toBe(false)
      expect(() => resolveApiProxyTarget(attack, 'http://euframe-backend:21011')).toThrow(InvalidApiProxyPathError)
    }
  })
})

describe('apiProxy middleware', () => {
  const middlewarePath = '../../server/middleware/apiProxy'

  beforeEach(() => {
    proxyRequestMock.mockClear()
    runtime.config = { apiProxyTarget: 'http://127.0.0.1:21011' }
  })

  afterEach(() => {
    vi.resetModules()
  })

  it('forwards whitelisted requests with redirect: manual and picks up runtime target overrides', async () => {
    const { default: handler } = await import(/* @vite-ignore */ middlewarePath) as {
      default: (event: { path: string }) => unknown
    }

    const firstEvent = { path: '/api/v1/recommendations?size=5' }
    await handler(firstEvent)
    expect(proxyRequestMock).toHaveBeenLastCalledWith(
      firstEvent,
      'http://127.0.0.1:21011/api/v1/recommendations?size=5',
      { fetchOptions: API_PROXY_FETCH_OPTIONS }
    )

    runtime.config = { apiProxyTarget: 'http://euframe-backend:21011/' }
    const secondEvent = { path: '/api/v1/media/9/content' }
    await handler(secondEvent)
    expect(proxyRequestMock).toHaveBeenLastCalledWith(
      secondEvent,
      'http://euframe-backend:21011/api/v1/media/9/content',
      { fetchOptions: { redirect: 'manual' } }
    )
  })

  it('ignores non-API requests and rejects traversal with HTTP 400', async () => {
    const { default: handler } = await import(/* @vite-ignore */ middlewarePath) as {
      default: (event: { path: string }) => unknown
    }

    expect(handler({ path: '/' })).toBeUndefined()
    expect(handler({ path: '/api/_nuxt_icon/lucide.json' })).toBeUndefined()
    expect(proxyRequestMock).not.toHaveBeenCalled()

    expect(() => handler({ path: '/api/v1/%2e%2e/%2e%2e/actuator/env' })).toThrow(expect.objectContaining({
      statusCode: 400
    }))
    expect(proxyRequestMock).not.toHaveBeenCalled()
  })
})
