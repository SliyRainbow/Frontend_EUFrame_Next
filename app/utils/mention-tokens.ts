/**
 * 纯文本里的 @ 提及定位。
 *
 * 正文只有给人看的 "@昵称"，谁被 @ 了由一份权威名单决定：
 *   - 写入时来自 [useMentionDraft](../composables/content/useMentionDraft.ts) 记录的点选结果；
 *   - 读取时来自服务端返回的 mentions（文章评论）。
 *
 * 这里只负责把名单里的每条提及认领到正文的某一处 "@昵称"，
 * **不做"扫描 @昵称 反查用户"**——老库昵称含空格和中文（如 "Kraver Solans"、"圣刃"），
 * 纯文本反查既有歧义又匹配不到大多数真实用户。
 */
export interface MentionRef {
  id: string
  label: string
}

export interface MentionClaim {
  start: number
  end: number
  id: string
  label: string
}

/** 与后端 JsoupForumContentSanitizer / ck_comment_mentions 一致：提及 id 必须是纯数字。 */
const MENTION_ID = /^\d{1,19}$/

/**
 * 按插入顺序逐条认领「第一处尚未被认领的同名文本」，认领结果再按出现位置排序——
 * 这样名单顺序与文本顺序不一致（把光标移回前面又 @ 了一个）也能正确还原。
 * 找不到对应文本的提及（用户手动删掉了）直接丢弃。
 */
export function claimMentions(text: string, mentions: ReadonlyArray<MentionRef> = []): MentionClaim[] {
  if (!text || mentions.length === 0) return []
  const claims: MentionClaim[] = []
  for (const mention of mentions) {
    if (!mention?.label || !MENTION_ID.test(mention.id)) continue
    const token = `@${mention.label}`
    let from = 0
    for (;;) {
      const start = text.indexOf(token, from)
      if (start < 0) break
      const end = start + token.length
      if (!claims.some(claim => start < claim.end && claim.start < end)) {
        claims.push({ start, end, id: mention.id, label: mention.label })
        break
      }
      from = start + 1
    }
  }
  return claims.sort((left, right) => left.start - right.start)
}
