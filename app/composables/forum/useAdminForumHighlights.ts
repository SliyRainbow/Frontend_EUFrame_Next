import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/error-message'
import { fetchForumHighlightSlots, saveForumHighlightSlots } from '../../features/forum/api/forum-highlights'
import { fetchAdminForumTopics, type AdminForumTopicItem } from '../../features/forum/api/forum-admin'
import type { ForumHighlightSlot, ForumHighlightWrite } from '../../features/forum/model/forum-highlight'

/** 管理员的整组编辑状态；保存响应直接成为下一版本，冲突时保留本地内容。 */
export function useAdminForumHighlights() {
  const { t } = useI18n()
  const { sessionKey, isBackoffice } = useAuthSession()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const requests = useRequestScope(sessionKey)
  const searchRequests = useRequestScope(sessionKey)
  const slots = ref<ForumHighlightSlot[]>([])
  const baseline = ref('')
  const pending = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const saved = ref(false)
  const candidates = ref<AdminForumTopicItem[]>([])
  const searching = ref(false)
  const searchError = ref<string | null>(null)
  const conflict = ref(false)
  const dirty = computed(() => baseline.value !== '' && JSON.stringify(slots.value) !== baseline.value)

  function reset() {
    slots.value = []; baseline.value = ''; candidates.value = []; error.value = null; searchError.value = null
    pending.value = false; saving.value = false; searching.value = false; saved.value = false; conflict.value = false
  }
  async function load() {
    if (!isBackoffice.value || pending.value || saving.value) return
    const request = requests.begin(true)
    pending.value = true
    error.value = null
    try {
      const rows = await fetchForumHighlightSlots({ apiBase, signal: request.signal })
      if (!request.current()) return
      slots.value = rows
      baseline.value = JSON.stringify(rows)
      conflict.value = false
      saved.value = false
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) error.value = resolveErrorMessage(reason, t, 'forum.highlight.loadFailed')
    } finally { if (request.current()) pending.value = false; request.finish() }
  }
  async function search(keyword: string) {
    if (!isBackoffice.value) return
    const request = searchRequests.begin(true)
    searching.value = true
    searchError.value = null
    candidates.value = []
    try {
      const page = await fetchAdminForumTopics({ status: 'PUBLISHED', keyword: keyword.trim() || undefined, page: 1, size: 20 }, { apiBase, signal: request.signal })
      if (request.current()) candidates.value = page.content
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) searchError.value = resolveErrorMessage(reason, t, 'forum.highlight.loadFailed')
    } finally { if (request.current()) searching.value = false; request.finish() }
  }
  async function save() {
    if (!isBackoffice.value || pending.value || saving.value || conflict.value || slots.value.length !== 5) return
    const request = requests.begin()
    saving.value = true
    error.value = null
    saved.value = false
    const payload: ForumHighlightWrite[] = slots.value.map(slot => ({
      position: slot.position, topicId: slot.topicId, recommendation: slot.recommendation,
      enabled: slot.enabled, startsAt: slot.startsAt, endsAt: slot.endsAt, version: slot.version
    }))
    try {
      const rows = await saveForumHighlightSlots(payload, { apiBase, signal: request.signal })
      if (!request.current()) return
      slots.value = rows
      baseline.value = JSON.stringify(rows)
      saved.value = true
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) {
        conflict.value = reason instanceof ApiError && reason.status === 409
        error.value = resolveErrorMessage(reason, t, 'forum.highlight.saveFailed')
      }
    } finally { if (request.current()) saving.value = false; request.finish() }
  }
  function move(index: number, direction: -1 | 1) {
    const destination = index + direction
    const from = slots.value[index]
    const to = slots.value[destination]
    if (!from || !to || saving.value || pending.value) return
    slots.value[index] = { ...to, position: from.position, version: from.version }
    slots.value[destination] = { ...from, position: to.position, version: to.version }
  }
  function clear(index: number) {
    const slot = slots.value[index]
    if (slot && !saving.value) slots.value[index] = { ...slot, topicId: null, title: null, coverImage: '', available: false,
      enabled: false, recommendation: '', startsAt: null, endsAt: null }
  }
  function select(index: number, topic: AdminForumTopicItem) {
    const slot = slots.value[index]
    if (!slot || saving.value || slots.value.some(item => item.topicId === topic.id)) return
    slots.value[index] = { ...slot, topicId: topic.id, title: topic.title, coverImage: topic.coverImage,
      available: true, enabled: true }
  }
  watch(sessionKey, () => { reset(); void load() }, { flush: 'sync' })
  onMounted(load)
  return { slots, pending, saving, error, saved, conflict, dirty, candidates, searching, searchError, load, search, save, move, clear, select }
}
