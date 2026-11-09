/**
 * 站内表情短代码协议：[g=分类/文件名]。新内容与迁移入库统一使用规范格式。
 * 阅读路径保留对既有裸格式 [分类/文件名] 的识别，供尚未整理的其他文本使用。
 *
 * 存储层（评论 content_text / 论坛回复 HTML 文本节点 / 私信 content）一律保存
 * 规范短代码，纯文本与富文本展示共用拆分器并以 <img> 展示。只有命中清单
 * （smilies-manifest，即 public/smilies 下真实存在的文件）的代码才渲染成图片，
 * 其余保持原文——这同时是防止路径注入的白名单。
 */
import { SMILEY_CATEGORIES } from '../config/smilies-manifest'
import { claimMentions, type MentionRef } from './mention-tokens'

export { SMILEY_CATEGORIES }

/** 分类 → 文件集合，用于 O(1) 白名单校验 */
const CATALOG = new Map(SMILEY_CATEGORIES.map(category => [category.name, new Set(category.files)]))

/** 文件名 → 所在分类：老数据存在分类写错的引用（如 [经典/aj.gif] 实际在小马目录），按文件名兜底。 */
const FILE_INDEX = new Map<string, string>()
for (const category of SMILEY_CATEGORIES) {
  for (const file of category.files) {
    if (!FILE_INDEX.has(file)) FILE_INDEX.set(file, category.name)
  }
}

/** 老站已丢失的表情文件 → 现存的同角色表情（只影响历史内容的渲染兜底，新内容选不到这些名字）。 */
const LEGACY_ALIASES: Record<string, string> = {
  'fs1.gif': 'fluttershy.png',
  'pp1.gif': 'pp_smile.gif',
  'rd1.gif': 'rdsmile.png',
  'ts1.gif': 'ts_peaceful.gif'
}

/** 代码引用 → 实际渲染的分类/文件：精确命中 → 跨分类文件名兜底 → 丢失文件别名；null = 保持原文。 */
function resolveSmiley(category: string, file: string): { category: string, file: string } | null {
  if (isKnownSmiley(category, file)) return { category, file }
  const byFile = FILE_INDEX.get(file)
  if (byFile) return { category: byFile, file }
  const alias = LEGACY_ALIASES[file]
  const aliasCategory = alias ? FILE_INDEX.get(alias) : undefined
  if (alias && aliasCategory) return { category: aliasCategory, file: alias }
  return null
}

/**
 * 短代码语法：g= 前缀可选，分类与文件名都不含斜杠和方括号。
 * 裸格式可能误匹配普通文字（如 "[天气/心情]"）——靠清单白名单兜底，
 * 只有分类和文件都真实存在才渲染成图。
 */
const SMILEY_PATTERN = /\[(?:g=)?([^[\]/]+)\/([^[\]/]+)\]/g

export interface SmileySegment {
  type: 'text' | 'smiley' | 'mention'
  /** text 段：原文；smiley 段：完整短代码（便于回显/调试）；mention 段："@昵称" */
  text: string
  category?: string
  file?: string
  url?: string
  /** mention 段：被 @ 的用户 id，渲染成 /user/{id} 链接 */
  userId?: string
}

export function isKnownSmiley(category: string, file: string): boolean {
  return CATALOG.get(category)?.has(file) ?? false
}

export function smileyCode(category: string, file: string): string {
  return `[g=${category}/${file}]`
}

export function smileyUrl(category: string, file: string): string {
  return `/smilies/${encodeURIComponent(category)}/${encodeURIComponent(file)}`
}

/** 仅识别站内清单中的表情地址，供富文本图片白名单使用。 */
export function smileyFromUrl(url: string): { category: string, file: string } | null {
  const match = /^\/smilies\/([^/?#]+)\/([^/?#]+)$/.exec(url)
  if (!match) return null
  try {
    const category = decodeURIComponent(match[1]!)
    const file = decodeURIComponent(match[2]!)
    return isKnownSmiley(category, file) ? { category, file } : null
  } catch {
    return null
  }
}

/**
 * 把含短代码的纯文本拆成 文本/表情/提及 段序列；未命中白名单的代码按普通文本保留。
 *
 * `mentions` 是权威名单（服务端返回或本地点选记录），只有名单里的 "@昵称" 才会成为链接；
 * 不传就是纯粹的表情拆分，行为与从前一致。
 */
export function splitSmileyText(text: string, mentions: ReadonlyArray<MentionRef> = []): SmileySegment[] {
  const claims = claimMentions(text, mentions)
  if (claims.length === 0) return splitSmilies(text)

  // 先按提及切段，提及之间的普通文本再各自做表情拆分——两种标记互不嵌套
  const segments: SmileySegment[] = []
  let cursor = 0
  for (const claim of claims) {
    if (claim.start > cursor) segments.push(...splitSmilies(text.slice(cursor, claim.start)))
    segments.push({ type: 'mention', text: `@${claim.label}`, userId: claim.id })
    cursor = claim.end
  }
  if (cursor < text.length) segments.push(...splitSmilies(text.slice(cursor)))
  return segments
}

function splitSmilies(text: string): SmileySegment[] {
  if (!text || !text.includes('[')) return text ? [{ type: 'text', text }] : []
  const segments: SmileySegment[] = []
  let lastIndex = 0
  for (const match of text.matchAll(SMILEY_PATTERN)) {
    const [code, category, file] = match
    if (!category || !file) continue
    const resolved = resolveSmiley(category, file)
    if (!resolved) continue
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) })
    }
    segments.push({
      type: 'smiley',
      text: code,
      category: resolved.category,
      file: resolved.file,
      url: smileyUrl(resolved.category, resolved.file)
    })
    lastIndex = match.index + code.length
  }
  if (lastIndex < text.length) segments.push({ type: 'text', text: text.slice(lastIndex) })
  return segments
}

/** 会话列表等单行预览场景：把表情代码折叠成占位文字（例如 "[表情]"）。 */
export function collapseSmilies(text: string, placeholder: string): string {
  if (!text || !text.includes('[')) return text
  return text.replace(SMILEY_PATTERN, (code, category: string, file: string) =>
    resolveSmiley(category, file) ? placeholder : code)
}
