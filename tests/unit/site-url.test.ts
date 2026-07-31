import { resolveSiteOrigin, resolveSiteUrl } from '../../app/utils/site-url'

describe('site URL resolution', () => {
  it('prefers the configured trusted origin over the request Host', () => {
    expect(resolveSiteOrigin({
      configured: 'https://eqmemory.cn/base/path',
      requestUrl: new URL('https://attacker.example/video'),
      dev: false
    })).toBe('https://eqmemory.cn')
  })

  it('allows localhost request origins only in development', () => {
    expect(resolveSiteOrigin({
      requestUrl: new URL('http://localhost:3456/video'),
      dev: true
    })).toBe('http://localhost:3456')
  })

  it('rejects an unconfigured production origin instead of trusting Host', () => {
    expect(() => resolveSiteOrigin({
      requestUrl: new URL('https://attacker.example/video'),
      dev: false
    })).toThrow(/NUXT_PUBLIC_SITE_URL/)
  })

  it('builds absolute URLs without retaining configured base paths', () => {
    expect(resolveSiteUrl('https://eqmemory.cn', '/music/1')).toBe('https://eqmemory.cn/music/1')
  })
})
