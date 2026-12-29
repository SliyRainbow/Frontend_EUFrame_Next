import { useState } from '#imports'
import type { ForumTopicType } from '../../features/forum/api/forum'

export interface ForumQuickPostHandoffDraft {
  board: string
  type: ForumTopicType
  title: string
  topicName: string
  text: string
  images: string[]
  cover: string
}

interface StoredForumQuickPostHandoff extends ForumQuickPostHandoffDraft {
  sessionKey: string
}

/**
 * 快速发帖 → 完整编辑器的一次性客户端交接态：
 * 仅存于当前运行时内存（useState），消费一次或账号会话变化时立即清空，
 * 避免刷新 `/creator/new?type=FORUM` 或切换账号后重新注入过期草稿。
 */
export function useForumQuickPostHandoff() {
  const pending = useState<StoredForumQuickPostHandoff | null>('forum-quick-post-handoff', () => null)

  function save(draft: ForumQuickPostHandoffDraft, sessionKey: string) {
    pending.value = {
      board: draft.board,
      type: draft.type,
      title: draft.title,
      topicName: draft.topicName,
      text: draft.text,
      images: [...draft.images],
      cover: draft.cover,
      sessionKey
    }
  }

  function consume(sessionKey: string): ForumQuickPostHandoffDraft | null {
    const current = pending.value
    pending.value = null
    if (!current || current.sessionKey !== sessionKey) return null
    const { sessionKey: _owner, ...draft } = current
    return { ...draft, images: [...draft.images] }
  }

  function clear() {
    pending.value = null
  }

  return { pending, save, consume, clear }
}
