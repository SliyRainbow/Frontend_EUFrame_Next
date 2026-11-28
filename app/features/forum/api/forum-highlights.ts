import { buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'
import { normalizeId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safe-url'
import type { ForumHighlight, ForumHighlightSlot, ForumHighlightWrite } from '../model/forum-highlight'

function mapSlot(slot: ForumHighlightSlot): ForumHighlightSlot {
  return { ...slot, topicId: slot.topicId == null ? null : normalizeId(slot.topicId), coverImage: safeImageUrl(slot.coverImage) }
}

export async function fetchForumHighlights(options: ApiRequestOptions = {}): Promise<ForumHighlight[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(() => fetcher<ForumHighlight[]>('/api/v1/forum/highlights', buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'forum.highlight.loadFailed')
  return items.map(item => ({ ...item, topicId: normalizeId(item.topicId), coverImage: safeImageUrl(item.coverImage) }))
}

export async function fetchForumHighlightSlots(options: ApiRequestOptions = {}): Promise<ForumHighlightSlot[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(() => fetcher<ForumHighlightSlot[]>('/api/v1/admin/forum/highlights', buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'forum.highlight.loadFailed')
  return items.map(mapSlot)
}

export async function saveForumHighlightSlots(slots: ForumHighlightWrite[], options: ApiRequestOptions = {}): Promise<ForumHighlightSlot[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(() => fetcher<ForumHighlightSlot[]>('/api/v1/admin/forum/highlights', buildOptions({
    apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: { slots }
  })), 'forum.highlight.saveFailed')
  return items.map(mapSlot)
}
