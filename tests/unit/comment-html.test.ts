import { describe, expect, it } from 'vitest'
import { commentHtmlToText, commentTextToHtml } from '../../app/utils/comment-html'

/**
 * 纯文本评论 → 富文本 HTML（论坛回复区与文章评论区共用）。
 * 提及必须由调用方给出的 { id, label } 名单还原，而不是扫描 "@昵称" 反查用户——
 * 老库昵称含空格和中文，纯文本反查既有歧义也匹配不到大多数真实用户。
 */
describe('commentTextToHtml', () => {
  it('wraps plain text in a paragraph and escapes HTML', () => {
    expect(commentTextToHtml('你好')).toBe('<p>你好</p>')
    expect(commentTextToHtml('1 < 2 && "x"')).toBe('<p>1 &lt; 2 &amp;&amp; &quot;x&quot;</p>')
    expect(commentTextToHtml('<script>alert(1)</script>'))
      .toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')
  })

  it('returns an empty string for blank input', () => {
    expect(commentTextToHtml('   ')).toBe('')
    expect(commentTextToHtml('')).toBe('')
  })

  it('renders picked mentions as span[data-mention]', () => {
    const html = commentTextToHtml('@圣刃 你怎么看', [{ id: '42', label: '圣刃' }])
    expect(html).toBe('<p><span data-mention="42">@圣刃</span> 你怎么看</p>')
  })

  it('handles display names containing spaces', () => {
    const html = commentTextToHtml('@Kraver Solans 帮忙看看', [{ id: '7', label: 'Kraver Solans' }])
    expect(html).toBe('<p><span data-mention="7">@Kraver Solans</span> 帮忙看看</p>')
  })

  it('drops mentions whose text the user deleted', () => {
    const html = commentTextToHtml('算了不 at 他了', [{ id: '42', label: '圣刃' }])
    expect(html).toBe('<p>算了不 at 他了</p>')
  })

  it('restores mentions by text position, not by pick order', () => {
    // 先 @ 了 B，又把光标移到前面 @ 了 A —— 名单顺序与文本顺序相反
    const html = commentTextToHtml('@A 和 @B 都看下', [
      { id: '2', label: 'B' },
      { id: '1', label: 'A' }
    ])
    expect(html).toBe('<p><span data-mention="1">@A</span> 和 <span data-mention="2">@B</span> 都看下</p>')
  })

  it('gives two same-named users distinct occurrences', () => {
    const html = commentTextToHtml('@重名 @重名', [
      { id: '1', label: '重名' },
      { id: '2', label: '重名' }
    ])
    expect(html).toBe('<p><span data-mention="1">@重名</span> <span data-mention="2">@重名</span></p>')
  })

  it('ignores mentions whose id is not a plain number', () => {
    // 与后端 JsoupForumContentSanitizer 的 MENTION_ID 一致；非数字 span 会被摊平，不如不发
    const html = commentTextToHtml('@x 在吗', [{ id: '1 onload=alert(1)', label: 'x' }])
    expect(html).toBe('<p>@x 在吗</p>')
  })

  it('turns newlines into <br> so the read direction round-trips', () => {
    const html = commentTextToHtml('第一行\n第二行')
    expect(html).toBe('<p>第一行<br>第二行</p>')
    expect(commentHtmlToText(html)).toBe('第一行\n第二行')
  })

  it('round-trips a mention back to readable text', () => {
    const html = commentTextToHtml('@圣刃 在吗', [{ id: '42', label: '圣刃' }])
    expect(commentHtmlToText(html)).toBe('@圣刃 在吗')
  })
})

/**
 * ``` 围栏与贴图：编辑框仍是纯文本，只认这两条 Markdown 习惯，
 * 产出的块结构和迁移进来的老回复一致（p / pre>code / img）。
 */
describe('commentTextToHtml code blocks and images', () => {
  it('turns a fenced block into pre/code keeping real newlines', () => {
    const html = commentTextToHtml('看这段：\n```\nconst a = 1\nconst b = 2\n```')
    expect(html).toBe('<p>看这段：</p><pre><code>const a = 1\nconst b = 2</code></pre>')
  })

  it('accepts a language tag on the fence without emitting it', () => {
    expect(commentTextToHtml('```java\nint a = 1;\n```')).toBe('<pre><code>int a = 1;</code></pre>')
  })

  it('escapes HTML inside code and leaves @ alone', () => {
    // 代码里的 @Override 不是在叫人，围栏内不做提及替换
    const html = commentTextToHtml('```\n@Override\nif (a < b) {}\n```', [{ id: '1', label: 'Override' }])
    expect(html).toBe('<pre><code>@Override\nif (a &lt; b) {}</code></pre>')
  })

  it('keeps text on both sides of a fence', () => {
    expect(commentTextToHtml('前\n```\nx\n```\n后')).toBe('<p>前</p><pre><code>x</code></pre><p>后</p>')
  })

  it('appends attached images as their own blocks', () => {
    const html = commentTextToHtml('看图', [], ['https://cdn.example.com/a.png', '/api/uploads/b.png'])
    expect(html).toBe('<p>看图</p><p><img src="https://cdn.example.com/a.png" alt="" loading="lazy" decoding="async"></p>'
      + '<p><img src="/api/uploads/b.png" alt="" loading="lazy" decoding="async"></p>')
  })

  it('allows an image-only reply', () => {
    expect(commentTextToHtml('', [], ['https://cdn.example.com/a.png']))
      .toBe('<p><img src="https://cdn.example.com/a.png" alt="" loading="lazy" decoding="async"></p>')
  })

  it('drops image urls that are neither http(s) nor a site-relative path', () => {
    expect(commentTextToHtml('x', [], ['javascript:alert(1)', 'data:image/png;base64,AAA']))
      .toBe('<p>x</p>')
  })
})
