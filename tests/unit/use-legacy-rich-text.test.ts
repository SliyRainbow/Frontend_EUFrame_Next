/**
 * useLegacyRichText 单测——只覆盖"WordPress + B 站采集脏数据"的兼容场景。
 *
 * 这套测试天生短命：投稿系统切到 Tiptap+JSON 时整个模块 + 测试一起删掉。
 * 现阶段保证以下脏点不再漏出去：
 *   - data-v-* / class / style / id 等无意义属性被剥光
 *   - <a> 强制 target="_blank" + rel="noopener noreferrer nofollow ugc"
 *   - javascript: / vbscript: / data: 协议链接被拦截（保留可读文字）
 *   - 'rn' / 'rnrn' 字面换行被还原为 <br>
 *   - 未列入白名单的标签（<script>/<iframe>/采集来的怪标签）被剥成纯文本
 *   - asPlainText 模式下 SEO meta 不会带任何标签
 */
import { describe, expect, it } from 'vitest'
import { renderLegacyRichText, toLegacyPlainText } from '../../app/composables/legacy/useLegacyRichText'

describe('renderLegacyRichText', () => {
  it('剥光 Vue scoped 残留属性，仅保留语义标签', () => {
    const dirty = '<strong><span class="desc-info-text" data-v-1d530b8d="">作者：Viva Reverie</span></strong>'
    const clean = renderLegacyRichText(dirty)
    expect(clean).toContain('<strong>')
    expect(clean).toContain('<span>')
    expect(clean).toContain('作者：Viva Reverie')
    expect(clean).not.toContain('data-v-')
    expect(clean).not.toContain('desc-info-text')
    expect(clean).not.toContain('class=')
  })

  it('rn / rnrn 字面换行还原为 <br>', () => {
    const dirty = '第一行rnrn第二行rn第三行'
    const clean = renderLegacyRichText(dirty)
    expect(clean).toBe('第一行<br><br>第二行<br>第三行')
  })

  it('a 标签强制补 target / rel，且仅放行 http(s)/mailto', () => {
    const dirty = '<a href="https://youtu.be/abc" data-search-key="x" class="jump-link">YT</a>'
    const clean = renderLegacyRichText(dirty)
    expect(clean).toMatch(/href="https:\/\/youtu\.be\/abc"?/)
    expect(clean).toContain('target="_blank"')
    expect(clean).toContain('rel="noopener noreferrer nofollow ugc"')
    expect(clean).not.toContain('data-search-key')
    expect(clean).not.toContain('jump-link')
  })

  it('协议相对 //host 自动补 https:', () => {
    const dirty = '<a href="//search.bilibili.com/all">搜索</a>'
    const clean = renderLegacyRichText(dirty)
    expect(clean).toMatch(/href="https:\/\/search\.bilibili\.com\//)
  })

  it('javascript / vbscript / data: 链接被拦截，保留可读文字（降级为 span）', () => {
    const dangerous = [
      '<a href="javascript:alert(1)">click me</a>',
      '<a href="vbscript:msgbox">click</a>',
      '<a href="data:text/html,<script>alert(1)</script>">click</a>'
    ]
    for (const dirty of dangerous) {
      const clean = renderLegacyRichText(dirty)
      expect(clean).not.toContain('javascript:')
      expect(clean).not.toContain('vbscript:')
      expect(clean).not.toContain('href=')
      expect(clean).toContain('click')
    }
  })

  it('script / iframe / 采集来的怪标签被剥成纯文本', () => {
    const dirty = '<script>alert(1)</script><iframe src="x"></iframe><i class="icon search-word"></i>正文'
    const clean = renderLegacyRichText(dirty)
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('<iframe')
    expect(clean).toContain('正文')
  })

  it('<i> 是白名单标签（语义斜体），但属性会被剥光', () => {
    const dirty = '<i class="icon search-word">x</i>'
    const clean = renderLegacyRichText(dirty)
    expect(clean).toBe('<i>x</i>')
  })

  it('空 / null / undefined 输入返回空串，不抛错', () => {
    expect(renderLegacyRichText('')).toBe('')
    expect(renderLegacyRichText(null)).toBe('')
    expect(renderLegacyRichText(undefined)).toBe('')
  })

  it('asPlainText 选项剥光所有标签，仅保留可读文字', () => {
    const dirty = '<strong>地址：<a href="https://x.com">x</a></strong>'
    expect(renderLegacyRichText(dirty, { asPlainText: true })).toBe('地址：x')
  })

  it('toLegacyPlainText 与 asPlainText 选项等价', () => {
    const dirty = '<strong>foo</strong>rn<em>bar</em>'
    expect(toLegacyPlainText(dirty)).toBe(renderLegacyRichText(dirty, { asPlainText: true }))
  })

  it('真实采集样本：B 站简介应该可阅读 + 链接可点 + 危险属性已剥', () => {
    const sample = [
      '<strong><span class="desc-info-text" data-v-1d530b8d="">地址：https://youtu.be/vjBnd82Y22s</span></strong>rnrn',
      '<strong><span class="desc-info-text" data-v-1d530b8d="">作者：Viva Reverie</span></strong>rnrn',
      '<strong><span class="reply-content-container root-reply" data-v-36229167=""><span class="reply-content">14年发布了这首Brony Polka的音乐</span></span></strong>'
    ].join('')
    const clean = renderLegacyRichText(sample)
    expect(clean).toContain('地址：https://youtu.be/vjBnd82Y22s')
    expect(clean).toContain('作者：Viva Reverie')
    expect(clean).toContain('14年发布了这首Brony Polka的音乐')
    expect(clean).not.toContain('data-v-')
    expect(clean).not.toContain('desc-info-text')
    expect(clean).not.toContain('reply-content')
    expect(clean).toContain('<br>')
  })
})
