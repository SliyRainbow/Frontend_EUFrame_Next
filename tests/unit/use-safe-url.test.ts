/**
 * useSafeUrl 单测：覆盖协议白名单的"通过 / 拦截 / 兜底"三类。
 *
 * 重点保证攻击向量都被堵掉（javascript:、vbscript:、data:text/html 等），
 * 同时正常 URL（http/https/相对路径/data:image）仍然能正确通过。
 */
import { describe, expect, it } from 'vitest'
import { bgImage, safeImageUrl, safeInternalRoute, safeUrl } from '../../app/composables/ui/useSafeUrl'

describe('safeUrl', () => {
  it.each([
    ['https://cdn.example.com/avatar.jpg'],
    ['http://example.com/x.png'],
    ['/uploads/avatar.jpg'],
    ['/api/uploads/x.png'],
    ['//cdn.example.com/avatar.jpg'],
    ['data:image/png;base64,iVBOR'],
    ['data:image/svg+xml;utf8,<svg/>'] // SVG 也是 image/* 类，业务允许
  ])('passes safe url: %s', (input) => {
    expect(safeUrl(input)).toBe(input)
  })

  it.each([
    ['javascript:alert(1)'],
    ['JavaScript:alert(1)'],
    ['vbscript:msgbox'],
    ['data:text/html,<script>'],
    ['data:application/javascript,alert(1)'],
    ['file:///etc/passwd']
  ])('rejects dangerous url: %s', (input) => {
    expect(safeUrl(input)).toBe('')
  })

  it.each([
    [null],
    [undefined],
    [''],
    ['   '],
    ['not a url at all'] // URL 解析失败 → 拒绝
  ])('returns fallback for empty / invalid: %s', (input) => {
    expect(safeUrl(input)).toBe('')
    expect(safeUrl(input, '/placeholder.png')).toBe('/placeholder.png')
  })

  it('preserves whitespace-trimmed url', () => {
    expect(safeUrl('  https://example.com/x  ')).toBe('https://example.com/x')
  })
})

describe('safeInternalRoute', () => {
  it.each([
    ['/video/123'],
    ['/music/a%20b?from=recommendation#player'],
    ['/search?q=music']
  ])('allows an internal route with one leading slash: %s', (input) => {
    expect(safeInternalRoute(input, '/video/fallback')).toBe(input)
  })

  it.each([
    ['//evil.example/path'],
    ['/%2f%2fevil.example/path'],
    ['/%252f%252fevil.example/path'],
    ['/\\evil.example/path'],
    ['/%5cevil.example/path'],
    ['/%255cevil.example/path'],
    ['/javascript:alert(1)'],
    ['/%6aavascript:alert(1)'],
    ['/data:text/html,<script>alert(1)</script>'],
    ['/vbscript:msgbox(1)'],
    ['/safe\npath'],
    ['/safe%0d%0apath'],
    ['https://example.com/video/1'],
    ['video/1'],
    ['/%E0%A4%A']
  ])('rejects unsafe or non-internal route: %s', (input) => {
    expect(safeInternalRoute(input, '/video/fallback')).toBe('/video/fallback')
  })
})

describe('safeImageUrl', () => {
  it.each([
    'thirdqq.qlogo.cn',
    'q.qlogo.cn',
    'q1.qlogo.cn',
    'q2.qlogo.cn',
    'q3.qlogo.cn',
    'q4.qlogo.cn',
    'qzapp.qlogo.cn'
  ])('upgrades exact trusted Tencent host: %s', (host) => {
    expect(safeImageUrl(`http://${host}/g?b=qq&nk=1&s=100#avatar`))
      .toBe(`https://${host}/g?b=qq&nk=1&s=100#avatar`)
  })

  it('matches trusted host names case-insensitively and upgrades protocol-relative URLs', () => {
    expect(safeImageUrl('HTTP://Q1.QLOGO.CN/path?a=1#x')).toBe('https://q1.qlogo.cn/path?a=1#x')
    expect(safeImageUrl('//qzapp.qlogo.cn/app/1/2?size=100')).toBe('https://qzapp.qlogo.cn/app/1/2?size=100')
  })

  it.each([
    'http://evil.example/avatar.png',
    'http://q1.qlogo.cn.evil.example/avatar.png',
    'http://q1.qlogo.cn@evil.example/avatar.png',
    'http://evil.example@q1.qlogo.cn/avatar.png'
  ])('rejects untrusted HTTP and hostname tricks: %s', (input) => {
    expect(safeImageUrl(input)).toBe('')
    expect(safeImageUrl(input, '/avatar-fallback.svg')).toBe('/avatar-fallback.svg')
  })

  it.each([
    ['https://cdn.example.com/avatar.jpg'],
    ['/uploads/avatar.jpg'],
    ['data:image/png;base64,iVBOR'],
    ['blob:https://example.com/1234']
  ])('preserves currently allowed image URL: %s', (input) => {
    expect(safeImageUrl(input)).toBe(input)
  })
})

describe('bgImage', () => {
  it('wraps a safe url into url("...")', () => {
    expect(bgImage('https://x.com/a.jpg')).toBe('url("https://x.com/a.jpg")')
  })

  it('returns undefined when raw is empty / unsafe', () => {
    expect(bgImage(null)).toBeUndefined()
    expect(bgImage('javascript:alert(1)')).toBeUndefined()
  })

  it('escapes backslashes and quotes to avoid CSS syntax injection', () => {
    // 含 " 的 URL 在标准 URL 类下是合法的（URL 不会拒），但 url(...) CSS 表达式里会逃逸字符串。
    // bgImage 应该转义 " 和 \，确保攻击者就算偷渡了引号也跳不出 url("...") 边界。
    const wrapped = bgImage('https://x.com/a")foo')
    expect(wrapped).toBeDefined()
    // 内容里的 " 必须被转义（前面加 \）；不能出现 `a")` 这样的"裸引号 + 闭括号"
    expect(wrapped).not.toContain('a")')
    expect(wrapped).toContain('a\\")')
  })
})
