/** Rich-text allow-list, URL and SSR parity tests. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { richTextToPlainText, sanitizeRichText } from '../../app/features/content/presentation/rich-text-sanitizer'

const LINK_REL = 'rel="noopener noreferrer nofollow ugc"'
const LINK_TARGET = 'target="_blank"'
const IMAGE_POLICY = [
  'referrerpolicy="no-referrer"',
  'loading="lazy"',
  'decoding="async"'
]

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sanitizeRichText', () => {
  it('keeps the editor formatting contract and strips presentation attributes', () => {
    const dirty = [
      '<p class="lead"><span data-editor="x">paragraph<br>line</span></p>',
      '<h1>h1</h1><h2>h2</h2><h3>h3</h3><h4>h4</h4><h5>h5</h5><h6>h6</h6>',
      '<strong>strong</strong><b>bold</b><em>em</em><i>italic</i><u>under</u><s>s</s><strike>strike</strike>',
      '<ul><li>bullet</li></ul><ol><li>ordered</li></ol>',
      '<blockquote id="quote">quote</blockquote><pre><code>code</code></pre><hr>'
    ].join('')
    const clean = sanitizeRichText(dirty)

    for (const tag of [
      'p', 'span', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i',
      'u', 's', 'strike', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr'
    ]) {
      expect(clean).toContain(`<${tag}`)
    }
    expect(clean).not.toMatch(/\s(?:class|id|style|data-[^=]*)=/)
  })

  it('preserves HTML source whitespace without injecting visual line breaks', () => {
    expect(sanitizeRichText('first\n\nsecond\nthird')).toBe('first\n\nsecond\nthird')
  })

  it('removes dangerous elements, event handlers, and table markup while preserving safe descendants', () => {
    const clean = sanitizeRichText([
      '<script>alert(1)</script><iframe src="https://evil.test">frame</iframe>',
      '<object data="https://evil.test"><strong>object</strong></object>',
      '<table class="grid"><tbody><tr><td colspan="2"><strong>cell</strong></td></tr></tbody></table>',
      '<p style="color:red" id="x" data-x="1" onclick="alert(2)">body</p>'
    ].join(''))

    expect(clean).not.toMatch(/<(?:script|iframe|object|table|tbody|tr|td)\b/)
    expect(clean).not.toMatch(/\s(?:colspan|style|id|data-x|onclick)=/)
    expect(clean).toContain('<strong>cell</strong>')
    expect(clean).toContain('<p>body</p>')
  })

  it('keeps only approved links and enforces the exact link policy', () => {
    const clean = sanitizeRichText([
      '<a href="https://example.com/path?q=1" target="_self" rel="opener">https</a>',
      '<a href="http://example.com">http</a>',
      '<a href="mailto:writer@example.com">mail</a>',
      '<a href="/articles/42?from=editor">internal</a>'
    ].join(''))

    expect(clean).toContain('href="https://example.com/path?q=1"')
    expect(clean).toContain('href="http://example.com"')
    expect(clean).toContain('href="mailto:writer@example.com"')
    expect(clean).toContain('href="/articles/42?from=editor"')
    expect(clean.match(new RegExp(LINK_REL, 'g'))).toHaveLength(4)
    expect(clean.match(new RegExp(LINK_TARGET, 'g'))).toHaveLength(4)
    expect(clean).not.toContain('target="_self"')
    expect(clean).not.toContain('rel="opener"')
  })

  it.each([
    '//evil.test/path',
    'ftp://evil.test/file',
    'javascript:alert(1)',
    'java&#x73;cript:alert(1)',
    'data:text/html,attack',
    'vbscript:msgbox(1)',
    'http:evil.test',
    'https:/evil.test',
    'https:\\evil.test/path',
    ' java\nscript:alert(1)'
  ])('unwraps malicious or ambiguous link %s', (href) => {
    expect(sanitizeRichText(`<a href="${href}" title="unsafe">label</a>`)).toBe('label')
  })

  it('keeps only controlled images and enforces the exact image policy', () => {
    const clean = sanitizeRichText([
      '<img src="https://cdn.example.com/image.png" alt="cover" title="Cover" width="0120" height="800"',
      ' loading="eager" decoding="sync" referrerpolicy="unsafe-url" class="legacy" onerror="alert(1)">',
      '<img src="/api/content/media-assets/42/content" alt="asset">'
    ].join(''))

    expect(clean).toContain('src="https://cdn.example.com/image.png" alt="cover" title="Cover" width="120" height="800"')
    expect(clean).toContain('src="/api/content/media-assets/42/content" alt="asset"')
    for (const policy of IMAGE_POLICY) expect(clean.match(new RegExp(policy, 'g'))).toHaveLength(2)
    expect(clean).not.toMatch(/\s(?:class|style|onerror)=/)
    expect(clean).not.toContain('loading="eager"')
    expect(clean).not.toContain('decoding="sync"')
    expect(clean).not.toContain('unsafe-url')
  })

  it.each([
    '/api/content/media-assets/abc/content',
    '/api/content/media-assets/42/content?download=1',
    '/other/image.png',
    '//evil.test/image.png',
    'ftp://evil.test/image.png',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'data:image/svg+xml,%3Csvg%3E',
    'https://cdn.example.com/vector.svg',
    'https://cdn.example.com/vector.SVG?download=1'
  ])('removes uncontrolled or SVG image %s but keeps alt text', (src) => {
    expect(sanitizeRichText(`<img src="${src}" alt="image description">`)).toBe('image description')
  })

  it('strips invalid dimensions and is stable across round trips', () => {
    const clean = sanitizeRichText([
      '<p><a href="/articles/9">internal</a></p>',
      '<img src="/api/content/media-assets/9/content" alt="asset" width="0" height="10001">'
    ].join(''))

    expect(clean).not.toMatch(/\s(?:width|height)=/)
    expect(sanitizeRichText(clean)).toBe(clean)
  })

  it('produces the same output when browser DOM globals are unavailable', () => {
    const dirty = '<p><strong>SSR</strong> <a href="/articles/1">link</a></p>'
    const browserResult = sanitizeRichText(dirty)
    vi.stubGlobal('DOMParser', undefined)
    vi.stubGlobal('document', undefined)
    expect(sanitizeRichText(dirty)).toBe(browserResult)
  })

  it('returns readable plain text without dangerous container contents', () => {
    const dirty = '<strong>address: <a href="https://x.test">x</a></strong><script>attack</script>'
    expect(sanitizeRichText(dirty, { asPlainText: true })).toBe('address: x')
    expect(richTextToPlainText(dirty)).toBe('address: x')
  })

  it('bounds rendered nesting while preserving deep content for SSR, browser rendering and text previews', () => {
    const depth = 12_000
    const nested = '<span>'.repeat(depth) + '正文 &amp; text' + '</span>'.repeat(depth)
    const source = `<p>before</p>${nested}<script>discard</script><p>after</p>`

    const clean = sanitizeRichText(source)
    expect(clean).toBe('<p>before</p>' + '<span>'.repeat(128) + '正文 &amp; text' + '</span>'.repeat(128) + '<p>after</p>')
    expect(sanitizeRichText(clean)).toBe(clean)
    expect(richTextToPlainText(source)).toBe('before 正文 & text after')
  })

  it('unwraps deeply nested unknown elements while preserving the descendant security policy', () => {
    const source = '<section>'.repeat(12_000)
      + '<a href="javascript:alert(1)">safe label</a><img src="data:text/html,attack" alt="image &amp; text">'
      + '<script>discard</script>' + '</section>'.repeat(12_000)

    expect(sanitizeRichText(source)).toBe('safe labelimage &amp; text')
    expect(richTextToPlainText(source)).toBe('safe label')
  })

  it('returns an empty string for empty input', () => {
    expect(sanitizeRichText('')).toBe('')
    expect(sanitizeRichText(null)).toBe('')
    expect(sanitizeRichText(undefined)).toBe('')
  })

  it('renders @ mentions as internal profile links', () => {
    const clean = sanitizeRichText('<p>ping <span data-mention="42">@小马</span></p>')

    expect(clean).toContain('href="/user/42"')
    expect(clean).toContain('class="rich-text-mention"')
    expect(clean).toContain('@小马')
    // 站内跳转，不该带外链的 target/rel
    expect(clean).not.toContain('target="_blank"')
  })

  it('flattens forged mention markers to plain spans', () => {
    const clean = sanitizeRichText('<span data-mention="javascript:alert(1)">@x</span>')

    expect(clean).toBe('<span>@x</span>')
    expect(clean).not.toContain('data-mention')
  })

  it('strips unrelated attributes from ordinary spans', () => {
    expect(sanitizeRichText('<span class="evil" onclick="x()">hi</span>')).toBe('<span>hi</span>')
  })

  it('keeps mention output stable across a second sanitize pass', () => {
    const once = sanitizeRichText('<p><span data-mention="42">@小马</span></p>')
    expect(sanitizeRichText(once)).toBe(once)
  })

  it('unwraps unlocked data-hide blocks by default, and preserves them with badges when revealHiddenRules is enabled', () => {
    const source = '<p>公开正文</p><div data-hide="reply"><p>评论后可见补充</p></div>'
    expect(sanitizeRichText(source)).toBe('<p>公开正文</p><p>评论后可见补充</p>')

    const revealed = sanitizeRichText(source, {
      revealHiddenRules: true,
      hiddenRuleLabels: { reply: '评论后可见' }
    })
    expect(revealed).toBe('<p>公开正文</p><div data-hide="reply" data-hide-label="评论后可见"><p>评论后可见补充</p></div>')
  })
})
