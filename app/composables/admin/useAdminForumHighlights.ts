/**
 * 社区讨论首页精选（Hero 轮播位）管理状态：
 * 在底层 5 固定槽位乐观锁协议（`position 1..5` + 逐槽 `version`）之上，
 * 提供与「内容分区精选」完全一致的动态精选列表、候选检索选入、顺位重排、独立推荐语、可选定时排期及冲突保护能力。
 */
import { computed, getCurrentInstance, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { fetchForumHighlightSlots, saveForumHighlightSlots } from '../../features/forum/api/highlights'
import { fetchAdminForumTopics, type AdminForumTopicItem } from '../../features/forum/api/admin'
import type { ForumHighlightSlot, ForumHighlightWrite } from '../../features/forum/model/highlight'

export const MAX_FORUM_HIGHLIGHT_SLOTS = 5
export const MAX_FORUM_HIGHLIGHT_RECOMMENDATION_LENGTH = 160

export interface ForumHighlightTopicMeta {
  boardName?: string
  authorName?: string
  createdAt?: string
  replyCount?: number
}

type ActiveForumHighlightItem = ForumHighlightSlot & { topicId: string }

function emptySlotPayload(): Omit<ForumHighlightSlot, 'position' | 'version'> {
  return {
    topicId: null,
    title: null,
    coverImage: '',
    available: false,
    recommendation: '',
    enabled: false,
    startsAt: null,
    endsAt: null
  }
}

export function useAdminForumHighlights(options: { autoLoad?: boolean } = {}) {
  const autoLoad = options.autoLoad ?? true
  const { t } = useI18n()
  const { sessionKey, isBackoffice } = useAuthSession()
  const feedback = useFeedback()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const requests = useRequestScope(sessionKey)
  const searchRequests = useRequestScope(sessionKey)

  const slots = ref<ForumHighlightSlot[]>([])
  const baseline = ref('')
  const loaded = ref(false)
  const pending = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const saved = ref(false)
  const conflict = ref(false)

  const pickerOpen = ref(false)
  const keyword = ref('')
  const candidates = ref<AdminForumTopicItem[]>([])
  const searching = ref(false)
  const searchError = ref<string | null>(null)
  const topicMetaById = ref<Record<string, ForumHighlightTopicMeta>>({})

  const dirty = computed(() => baseline.value !== '' && JSON.stringify(slots.value) !== baseline.value)
  const items = computed<ActiveForumHighlightItem[]>(() =>
    slots.value.filter((slot): slot is ActiveForumHighlightItem => Boolean(slot.topicId) && slot.enabled)
  )
  const pickedIdSet = computed(() => new Set(items.value.map(item => item.topicId)))
  const isFull = computed(() => items.value.length >= MAX_FORUM_HIGHLIGHT_SLOTS)

  function cacheCandidateMeta(list: AdminForumTopicItem[]) {
    if (!list.length) return
    const next = { ...topicMetaById.value }
    for (const topic of list) {
      next[topic.id] = {
        boardName: topic.boardName,
        authorName: topic.authorName,
        createdAt: topic.createdAt,
        replyCount: topic.replyCount
      }
    }
    topicMetaById.value = next
  }

  function findSlotIndexByActiveIndex(activeIndex: number): number {
    let seen = 0
    for (let idx = 0; idx < slots.value.length; idx++) {
      const slot = slots.value[idx]
      if (slot && slot.topicId && slot.enabled) {
        if (seen === activeIndex) return idx
        seen++
      }
    }
    return -1
  }

  function replaceActivePayloads(nextPicked: Array<Omit<ForumHighlightSlot, 'position' | 'version'>>) {
    if (slots.value.length !== MAX_FORUM_HIGHLIGHT_SLOTS) return
    slots.value = slots.value.map((slot, index) => {
      const payload = nextPicked[index] ?? emptySlotPayload()
      return {
        ...payload,
        position: slot.position,
        version: slot.version
      }
    })
  }

  function reset() {
    slots.value = []
    baseline.value = ''
    loaded.value = false
    candidates.value = []
    keyword.value = ''
    pickerOpen.value = false
    error.value = null
    searchError.value = null
    pending.value = false
    saving.value = false
    searching.value = false
    saved.value = false
    conflict.value = false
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
      loaded.value = true
      conflict.value = false
      saved.value = false
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) error.value = resolveErrorMessage(reason, t, 'forum.highlight.loadFailed')
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function search(rawKeyword = keyword.value) {
    if (!isBackoffice.value) return
    keyword.value = rawKeyword
    const request = searchRequests.begin(true)
    searching.value = true
    searchError.value = null
    candidates.value = []
    try {
      const page = await fetchAdminForumTopics(
        { status: 'PUBLISHED', keyword: rawKeyword.trim() || undefined, page: 1, size: 20 },
        { apiBase, signal: request.signal }
      )
      if (request.current()) {
        candidates.value = page.content
        cacheCandidateMeta(page.content)
      }
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) searchError.value = resolveErrorMessage(reason, t, 'forum.highlight.loadFailed')
    } finally {
      if (request.current()) searching.value = false
      request.finish()
    }
  }

  function openPicker() {
    if (saving.value || pending.value) return
    pickerOpen.value = true
    keyword.value = ''
    candidates.value = []
    searchError.value = null
    void search('')
  }

  function closePicker() {
    searchRequests.invalidate()
    searching.value = false
    pickerOpen.value = false
  }

  function addCandidate(topic: AdminForumTopicItem): boolean {
    if (
      saving.value
      || pending.value
      || slots.value.length !== MAX_FORUM_HIGHLIGHT_SLOTS
      || isFull.value
      || pickedIdSet.value.has(topic.id)
    ) {
      return false
    }
    cacheCandidateMeta([topic])
    const nextPicked: Array<Omit<ForumHighlightSlot, 'position' | 'version'>> = [
      ...items.value.map(item => ({
        topicId: item.topicId,
        title: item.title,
        coverImage: item.coverImage,
        available: item.available,
        recommendation: item.recommendation,
        enabled: true,
        startsAt: item.startsAt,
        endsAt: item.endsAt
      })),
      {
        topicId: topic.id,
        title: topic.title,
        coverImage: topic.coverImage ?? '',
        available: true,
        recommendation: '',
        enabled: true,
        startsAt: null,
        endsAt: null
      }
    ]
    replaceActivePayloads(nextPicked)
    return true
  }

  function removePick(activeIndex: number): boolean {
    if (saving.value || pending.value || activeIndex < 0 || activeIndex >= items.value.length) return false
    const nextPicked = items.value
      .filter((_, idx) => idx !== activeIndex)
      .map(item => ({
        topicId: item.topicId,
        title: item.title,
        coverImage: item.coverImage,
        available: item.available,
        recommendation: item.recommendation,
        enabled: true,
        startsAt: item.startsAt,
        endsAt: item.endsAt
      }))
    replaceActivePayloads(nextPicked)
    return true
  }

  function removeCandidate(topicId: string): boolean {
    const activeIndex = items.value.findIndex(item => item.topicId === topicId)
    if (activeIndex === -1) return false
    return removePick(activeIndex)
  }

  function movePick(activeIndex: number, delta: -1 | 1) {
    const target = activeIndex + delta
    if (saving.value || pending.value || activeIndex < 0 || target < 0 || activeIndex >= items.value.length || target >= items.value.length) {
      return
    }
    const nextPicked = items.value.map(item => ({
      topicId: item.topicId,
      title: item.title,
      coverImage: item.coverImage,
      available: item.available,
      recommendation: item.recommendation,
      enabled: true,
      startsAt: item.startsAt,
      endsAt: item.endsAt
    }))
    const current = nextPicked[activeIndex]!
    nextPicked[activeIndex] = nextPicked[target]!
    nextPicked[target] = current
    replaceActivePayloads(nextPicked)
  }

  function updateRecommendation(activeIndex: number, recommendation: string) {
    if (saving.value || pending.value) return
    const slotIndex = findSlotIndexByActiveIndex(activeIndex)
    const current = slots.value[slotIndex]
    if (!current) return
    slots.value[slotIndex] = { ...current, recommendation }
  }

  function updateSchedule(activeIndex: number, key: 'startsAt' | 'endsAt', isoOrNull: string | null) {
    if (saving.value || pending.value) return
    const slotIndex = findSlotIndexByActiveIndex(activeIndex)
    const current = slots.value[slotIndex]
    if (!current) return
    slots.value[slotIndex] = { ...current, [key]: isoOrNull }
  }

  function clearSchedule(activeIndex: number) {
    if (saving.value || pending.value) return
    const slotIndex = findSlotIndexByActiveIndex(activeIndex)
    const current = slots.value[slotIndex]
    if (!current) return
    slots.value[slotIndex] = { ...current, startsAt: null, endsAt: null }
  }

  function resetDraft() {
    if (saving.value || pending.value || !baseline.value) return
    slots.value = JSON.parse(baseline.value) as ForumHighlightSlot[]
    error.value = null
    conflict.value = false
  }

  async function save(): Promise<boolean> {
    if (!isBackoffice.value || pending.value || saving.value || conflict.value || slots.value.length !== MAX_FORUM_HIGHLIGHT_SLOTS) {
      return false
    }
    const request = requests.begin()
    saving.value = true
    error.value = null
    saved.value = false
    const payload: ForumHighlightWrite[] = slots.value.map(slot => ({
      position: slot.position,
      topicId: slot.topicId,
      recommendation: slot.recommendation,
      enabled: slot.enabled,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      version: slot.version
    }))
    try {
      const rows = await saveForumHighlightSlots(payload, { apiBase, signal: request.signal })
      if (!request.current()) return false
      slots.value = rows
      baseline.value = JSON.stringify(rows)
      saved.value = true
      conflict.value = false
      feedback.success(t('forum.highlight.saved'))
      return true
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) {
        conflict.value = reason instanceof ApiError && reason.status === 409
        error.value = resolveErrorMessage(reason, t, 'forum.highlight.saveFailed')
      }
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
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
    if (slot && !saving.value) {
      slots.value[index] = {
        ...slot,
        ...emptySlotPayload()
      }
    }
  }

  function select(index: number, topic: AdminForumTopicItem) {
    const slot = slots.value[index]
    if (!slot || saving.value || slots.value.some(item => item.topicId === topic.id)) return
    cacheCandidateMeta([topic])
    slots.value[index] = {
      ...slot,
      topicId: topic.id,
      title: topic.title,
      coverImage: topic.coverImage,
      available: true,
      enabled: true
    }
  }

  watch(sessionKey, () => {
    reset()
    if (autoLoad) void load()
  }, { flush: 'sync' })

  if (getCurrentInstance()) {
    onMounted(() => {
      if (autoLoad) void load()
    })
  }

  return {
    slots,
    items,
    loaded,
    pending,
    saving,
    error,
    saved,
    conflict,
    dirty,
    pickedIdSet,
    isFull,
    pickerOpen,
    keyword,
    candidates,
    searching,
    searchError,
    topicMetaById,
    load,
    search,
    searchCandidates: search,
    openPicker,
    closePicker,
    addCandidate,
    removeCandidate,
    removePick,
    movePick,
    updateRecommendation,
    updateSchedule,
    clearSchedule,
    resetDraft,
    save,
    move,
    clear,
    select
  }
}
