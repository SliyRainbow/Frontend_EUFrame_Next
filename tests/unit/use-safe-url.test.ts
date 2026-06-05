/**
 * useSafeUrl 单测：覆盖协议白名单的"通过 / 拦截 / 兜底"三类。
 *
 * 重点保证攻击向量都被堵掉（javascript:、vbscript:、data:text/html 等），
 * 同时正常 URL（http/https/相对路径/data:image）仍然能正确通过。
 */
import { describe, expect, it } from 'vitest'
import { bgImage, safeUrl } from '../../app/composables/ui/useSafeUrl'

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
