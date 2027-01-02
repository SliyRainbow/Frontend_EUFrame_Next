import type { AdminForumTopicEvent, AdminForumTopicStatus } from '../api/admin'
import type { StatusTone } from '../../../components/ui/StatusBadge.vue'

/** 将论坛管理帖子的状态映射为语义徽标色调，未列举状态回退为中性色。 */
export function adminForumTopicStatusTone(value: AdminForumTopicStatus): StatusTone {
  if (value === 'PUBLISHED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'REJECTED') return 'danger'
  return 'neutral'
}

/** 统计预览中普通正文的字符数，跳过受限、折叠及剧透内容。 */
export function countVisibleTopicCharacters(body: HTMLElement | null): number {
  if (!body) return 0
  let length = 0
  const tree = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node instanceof HTMLElement
        && node.matches('[data-hide], [data-hide-locked], details:not([open]), [data-spoiler], [data-smiley]')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
    }
  })
  for (let node = tree.nextNode(); node; node = tree.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      length += Array.from(node.textContent?.replace(/\s/gu, '') || '').length
    }
  }
  return length
}

const moderationActions: Record<string, string> = {
  'pinned=BOARD': 'pinBoard', 'pinned=GLOBAL': 'pinGlobal', 'pinned=NONE': 'unpin',
  'featured=true': 'feature', 'featured=false': 'unfeature', 'locked=true': 'lock', 'locked=false': 'unlock'
}

/** 将后台属性变更的审计字段映射为本地化操作，旧记录缺少明细时保留通用名称。 */
export function topicEventActions(event: AdminForumTopicEvent) {
  if (event.action === 'MODERATE') {
    const changes = event.detail.split(/\s+/).filter(key => Object.hasOwn(moderationActions, key))
    if (changes.length) return changes.map(key => moderationActions[key]!)
  }
  return [event.action]
}
