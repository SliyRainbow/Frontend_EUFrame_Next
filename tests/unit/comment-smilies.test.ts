import { sanitizeRichText } from '../../app/features/content/presentation/rich-text-sanitizer'
import { smileyFromUrl, smileyUrl } from '../../app/utils/smilies'

describe('rich comment smilies', () => {
  it('renders native smilies while preserving literal code and ordinary brackets', () => {
    const code = '[g=经典/qiang.gif]'
    const source = `<p>${code} [天气/心情] &lt;img src=x onerror=alert(1)&gt;</p><pre><code>${code}</code></pre><code>${code}</code>`
    const clean = sanitizeRichText(source, { renderSmilies: true })
    expect(clean).toContain(`src="${smileyUrl('经典', 'qiang.gif')}"`)
    expect(clean).toContain('data-smiley="经典"')
    expect(clean).toContain('[天气/心情]')
    expect(clean).toContain(`<pre><code>${code}</code></pre><code>${code}</code>`)
    expect(clean).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(clean.match(/<img /g)).toHaveLength(1)
    expect(sanitizeRichText(clean, { renderSmilies: true })).toBe(clean)
    expect(sanitizeRichText(`<p>${code}</p>`)).toBe(`<p>${code}</p>`)
  })

  it('recognizes exact bundled image paths without accepting traversal or arbitrary routes', () => {
    expect(smileyFromUrl(smileyUrl('经典', 'qiang.gif'))).toEqual({ category: '经典', file: 'qiang.gif' })
    for (const path of ['/smilies/%ZZ/a.gif', '/smilies/a/../qiang.gif', '/smilies/经典/%2e%2e%2fqiang.gif',
      '/smilies/经典/qiang.gif?url=https://evil.test', '/smilies/经典/missing.gif', '//evil.test/smilies/经典/qiang.gif']) {
      expect(smileyFromUrl(path)).toBeNull()
    }
  })

  it('does not interpret tokens inside HTML attributes or produce an image for unknown files', () => {
    const clean = sanitizeRichText('<p><a href="/docs?text=[g=经典/qiang.gif]">链接</a>[g=经典/missing.gif]</p>', { renderSmilies: true })
    expect(clean).toContain('href="/docs?text=[g=经典/qiang.gif]"')
    expect(clean).toContain('[g=经典/missing.gif]')
    expect(clean).not.toContain('<img')
  })
})
