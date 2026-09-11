/**
 * 评论编辑框的纯文本 ⇄ 富文本互转。论坛回复区与文章评论区共用一份，两边能力才对齐。
 *
 * 编辑框本身仍是纯文本 textarea，只认两条 Markdown 习惯：``` 围栏出代码块，
 * 图片走单独的附件列表（上传得到的地址）。这样不必把编辑框换成富文本编辑器，
 * 产出的结构又和迁移进来的老数据一致——都是 `<p>` / `<pre><code>` / `<img>` 这几种块。
 *
 * 提及不靠文本反查，而是由调用方带上 [useMentionDraft](../composables/content/useMentionDraft.ts)
 * 记录的 { id, label } 名单：老库昵称含中文和空格，纯文本解析既有歧义也匹配不到大多数真实用户。
 */
import { claimMentions, type MentionRef } from './mention-tokens'

/**
 * 富文本 → 纯文本。用于编辑框回填与不支持富文本时的兜底渲染；
 * 老数据迁移的回复是简单 <p>/<br> 结构，展平即可。
 */
export function commentHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&nbsp;', ' ')
    .trim()
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** 段落里的换行是 `<br>`；`<pre>` 里的换行是换行，所以那边只用 escapeHtml。 */
function escapeParagraphText(value: string): string {
  return escapeHtml(value).replaceAll('\n', '<br>')
}

/**
 * 允许的图片地址：绝对 http(s)，或站内上传返回的同源路径（`/api/uploads/…`）。
 * `(?!\/)` 挡掉协议相对地址（`//evil.com/x.png`），`(?!.*\.\.)` 挡掉路径穿越。
 * 与展示层 rich-text-sanitizer 的 INTERNAL_MEDIA_PATH 是同一口径。
 */
const SAFE_IMAGE_SRC = /^(https?:\/\/[^\s"'<>]+|\/(?!\/)(?!.*\.\.)[\w./-]+)$/i

/** ``` 围栏代码块：跨行、允许可选的语言标注（语言只作为书写习惯，不落进 HTML）。 */
const CODE_FENCE = /```[^\n]*\n?([\s\S]*?)```/g

/** 一段纯文本 → 一个 `<p>`，换行转 `<br>`，`@` 还原成 span[data-mention]。 */
function paragraphToHtml(text: string, mentions: ReadonlyArray<MentionRef>): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  let html = ''
  let cursor = 0
  for (const claim of claimMentions(trimmed, mentions)) {
    if (claim.start < cursor) continue
    html += escapeParagraphText(trimmed.slice(cursor, claim.start))
    html += `<span data-mention="${claim.id}">@${escapeParagraphText(claim.label)}</span>`
    cursor = claim.end
  }
  html += escapeParagraphText(trimmed.slice(cursor))
  return `<p>${html}</p>`
}

/** 编辑框内容 → 后端可接受的 HTML（`commentHtmlToText` 的反向操作）。 */
export function commentTextToHtml(
  text: string,
  mentions: ReadonlyArray<MentionRef> = [],
  images: ReadonlyArray<string> = []
): string {
  let html = ''
  let cursor = 0
  for (const fence of text.matchAll(CODE_FENCE)) {
    html += paragraphToHtml(text.slice(cursor, fence.index), mentions)
    const code = (fence[1] ?? '').replace(/\n+$/, '')
    // 代码块里的 @ 不该变成提及：程序员写 @Override 不是在叫人
    if (code.trim()) html += `<pre><code>${escapeHtml(code)}</code></pre>`
    cursor = fence.index + fence[0].length
  }
  html += paragraphToHtml(text.slice(cursor), mentions)

  for (const url of images) {
    if (SAFE_IMAGE_SRC.test(url)) html += `<p><img src="${escapeHtml(url)}" alt=""></p>`
  }
  return html
}
