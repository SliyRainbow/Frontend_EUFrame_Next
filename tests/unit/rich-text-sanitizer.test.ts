/** 文章 HTML 展示白名单与链接协议安全测试。 */
import { describe, expect, it } from 'vitest'
import { sanitizeRichText, richTextToPlainText } from '../../app/features/content/presentation/rich-text-sanitizer'

describe('sanitizeRichText', () => {
  it('剥除展示层属性，仅保留语义标签', () => {
    const dirty = '<strong><span class="article-copy" data-source="editor">作者：Viva Reverie</span></strong>'
    const clean = sanitizeRichText(dirty)
    expect(clean).toContain('<strong>')
    expect(clean).toContain('<span>')
    expect(clean).toContain('作者：Viva Reverie')
    expect(clean).not.toContain('data-source')
    expect(clean).not.toContain('article-copy')
    expect(clean).not.toContain('class=')
  })

  it('标准换行转换为 <br>', () => {
    const dirty = '第一行\n\n第二行\n第三行'
    const clean = sanitizeRichText(dirty)
    expect(clean).toBe('第一行<br><br>第二行<br>第三行')
  })

  it('a 标签强制补 target / rel，且仅放行 http(s)/mailto', () => {
    const dirty = '<a href="https://youtu.be/abc" data-search-key="x" class="jump-link">YT</a>'
    const clean = sanitizeRichText(dirty)
    expect(clean).toMatch(/href="https:\/\/youtu\.be\/abc"?/)
    expect(clean).toContain('target="_blank"')
    expect(clean).toContain('rel="noopener noreferrer nofollow ugc"')
    expect(clean).not.toContain('data-search-key')
    expect(clean).not.toContain('jump-link')
  })

  it('协议相对 //host 自动补 https:', () => {
    const dirty = '<a href="//search.bilibili.com/all">搜索</a>'
    const clean = sanitizeRichText(dirty)
    expect(clean).toMatch(/href="https:\/\/search\.bilibili\.com\//)
  })

  it('javascript / vbscript / data: 链接被拦截，保留可读文字（降级为 span）', () => {
    const dangerous = [
      '<a href="javascript:alert(1)">click me</a>',
      '<a href="vbscript:msgbox">click</a>',
      '<a href="data:text/html,<script>alert(1)</script>">click</a>'
    ]
    for (const dirty of dangerous) {
      const clean = sanitizeRichText(dirty)
      expect(clean).not.toContain('javascript:')
      expect(clean).not.toContain('vbscript:')
      expect(clean).not.toContain('href=')
      expect(clean).toContain('click')
    }
  })

  it('script / iframe / 非白名单标签被剥成纯文本', () => {
    const dirty = '<script>alert(1)</script><iframe src="x"></iframe><i class="icon search-word"></i>正文'
    const clean = sanitizeRichText(dirty)
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('<iframe')
    expect(clean).toContain('正文')
  })

  it('<i> 是白名单标签（语义斜体），但属性会被剥光', () => {
    const dirty = '<i class="icon search-word">x</i>'
    const clean = sanitizeRichText(dirty)
    expect(clean).toBe('<i>x</i>')
  })

  it('允许安全正文图片，并剥除样式、事件和无关属性', () => {
    const dirty = '<img src="https://cdn.eqmemory.cn/a.png" alt="谱面" width="1200" height="800" class="legacy" style="width:999px" onerror="alert(1)">'
    const clean = sanitizeRichText(dirty)
    expect(clean).toContain('src="https://cdn.eqmemory.cn/a.png"')
    expect(clean).toContain('alt="谱面"')
    expect(clean).toContain('width="1200"')
    expect(clean).toContain('height="800"')
    expect(clean).toContain('loading="lazy"')
    expect(clean).toContain('decoding="async"')
    expect(clean).toContain('referrerpolicy="no-referrer"')
    expect(clean).not.toContain('class=')
    expect(clean).not.toContain('style=')
    expect(clean).not.toContain('onerror')
  })

  it('拒绝 data/javascript/blob 图片地址，并保留 alt 可读文字', () => {
    for (const src of ['data:image/svg+xml,x', 'javascript:alert(1)', 'blob:https://example.com/x']) {
      const clean = sanitizeRichText(`<img src="${src}" alt="图片说明">`)
      expect(clean).toBe('图片说明')
      expect(clean).not.toContain('<img')
    }
  })

  it('空 / null / undefined 输入返回空串，不抛错', () => {
    expect(sanitizeRichText('')).toBe('')
    expect(sanitizeRichText(null)).toBe('')
    expect(sanitizeRichText(undefined)).toBe('')
  })

  it('asPlainText 选项剥光所有标签，仅保留可读文字', () => {
    const dirty = '<strong>地址：<a href="https://x.com">x</a></strong>'
    expect(sanitizeRichText(dirty, { asPlainText: true })).toBe('地址：x')
  })

  it('richTextToPlainText 与 asPlainText 选项等价', () => {
    const dirty = '<strong>foo</strong>\n<em>bar</em>'
    expect(richTextToPlainText(dirty)).toBe(sanitizeRichText(dirty, { asPlainText: true }))
  })

  it('混合文章样本可阅读且危险属性被剥除', () => {
    const sample = [
      '<strong><span class="article-meta" data-editor-id="1">地址：https://youtu.be/vjBnd82Y22s</span></strong>\n\n',
      '<strong><span class="article-meta" data-editor-id="2">作者：Viva Reverie</span></strong>\n\n',
      '<strong><span class="article-body"><span>14年发布了这首 Brony Polka 的音乐</span></span></strong>'
    ].join('')
    const clean = sanitizeRichText(sample)
    expect(clean).toContain('地址：https://youtu.be/vjBnd82Y22s')
    expect(clean).toContain('作者：Viva Reverie')
    expect(clean).toContain('14年发布了这首 Brony Polka 的音乐')
    expect(clean).not.toContain('data-editor-id')
    expect(clean).not.toContain('article-meta')
    expect(clean).not.toContain('article-body')
    expect(clean).toContain('<br>')
  })
})
