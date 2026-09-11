/**
 * 纯文本输入框的 @ 提及草稿。
 *
 * 输入框里插入的是给人看的 `@昵称`，同时把 { id, label } 按插入顺序记在旁边；
 * 提交时由 `commentTextToHtml` 依这份名单还原成 `<span data-mention="{id}">@昵称</span>`。
 *
 * 刻意不做“提交时扫描 @昵称 反查用户”：老库迁移昵称含空格和中文（如 "Kraver Solans"、"圣刃"），
 * 纯文本反查既有歧义又匹配不到大多数真实用户——被 @ 的人是谁必须在点选那一刻就定下来。
 *
 * 用户把 `@昵称` 删掉时不需要同步维护名单：还原时找不到对应文本的提及会被丢弃。
 */
import { ref, type Ref } from 'vue'

export interface DraftMention {
  id: string
  label: string
}

export function useMentionDraft(draft: Ref<string>) {
  const mentions = ref<DraftMention[]>([])

  /** 追加 `@昵称 ` 到草稿末尾（与表情选择器一致），并记下这次提及的真实用户。 */
  function insert(user: DraftMention) {
    const needsSpace = draft.value.length > 0 && !draft.value.endsWith(' ')
    draft.value = `${draft.value}${needsSpace ? ' ' : ''}@${user.label} `
    mentions.value.push(user)
  }

  function reset() {
    draft.value = ''
    mentions.value = []
  }

  return { mentions, insert, reset }
}
