/**
 * 分区精选（Hero 板块编排）管理状态：支持按分区加载已配置精选列表、候选作品检索选入、
 * 顺位调整、独立推荐语编辑、乐观锁冲突保护及保存后前台 Hero 缓存失效。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchChannelHeroPicks,
  HERO_PICK_CHANNELS,
  MAX_CHANNEL_HERO_PICKS,
  saveChannelHeroPicks,
  type ChannelHeroPickItem
} from '../../features/content/api/channelHeroPicks'
import { fetchAdminContentList } from '../../features/content/api/review'
import type { ContentType } from '../../features/content/api/taxonomy'
import type { AdminContentItem } from '../../features/content/model/review'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'

function defaultSlotCount(type: ContentType): number {
  return type === 'VIDEO' || type === 'MUSIC' ? 5 : 6
}

function serializeDraft(items: ChannelHeroPickItem[]): string {
  return JSON.stringify(items.map(item => ({
    articleId: item.articleId,
    recommendation: item.recommendation
  })))
}

function cloneItems(items: ChannelHeroPickItem[]): ChannelHeroPickItem[] {
  return items.map((item, index) => ({ ...item, position: index + 1 }))
}

export function resolveChannelHeroType(raw: unknown): ContentType | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string') return null
  const upper = value.trim().toUpperCase()
  return (HERO_PICK_CHANNELS as readonly string[]).includes(upper) ? (upper as ContentType) : null
}

export function useAdminChannelHeroPicks(
  initialChannel: ContentType = 'VIDEO',
  options: { autoLoad?: boolean } = {}
) {
  const autoLoad = options.autoLoad ?? true
  const { t } = useI18n()
  const { sessionKey, isBackoffice } = useAuthSession()
  const feedback = useFeedback()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const invalidateHeroFeeds = useContentFeedInvalidation(key => key.endsWith('-hero'))
  const loadRequests = useRequestScope(sessionKey)
  const searchRequests = useRequestScope(sessionKey)

  const activeChannel = ref<ContentType>(initialChannel)
  const heroSlotCount = ref<number>(defaultSlotCount(initialChannel))
  const version = ref(0)
  const items = ref<ChannelHeroPickItem[]>([])
  const savedItems = ref<ChannelHeroPickItem[]>([])
  const baseline = ref('')
  const loaded = ref(false)
  const pending = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const conflict = ref(false)

  const pickerOpen = ref(false)
  const keyword = ref('')
  const candidates = ref<AdminContentItem[]>([])
  const searching = ref(false)
  const searchError = ref<string | null>(null)

  const dirty = computed(() => loaded.value && serializeDraft(items.value) !== baseline.value)
  const pickedIdSet = computed(() => new Set(items.value.map(item => item.articleId)))
  const isFull = computed(() => items.value.length >= MAX_CHANNEL_HERO_PICKS)

  function renumber() {
    items.value = items.value.map((item, index) => ({ ...item, position: index + 1 }))
  }

  function applyServerState(data: { type: ContentType; heroSlotCount: number; version: number; items: ChannelHeroPickItem[] }) {
    const resolvedChannel = resolveChannelHeroType(data?.type) ?? activeChannel.value
    activeChannel.value = resolvedChannel
    heroSlotCount.value = typeof data?.heroSlotCount === 'number' ? data.heroSlotCount : defaultSlotCount(resolvedChannel)
    version.value = typeof data?.version === 'number' ? data.version : 0
    const normalized = cloneItems(Array.isArray(data?.items) ? data.items : [])
    items.value = normalized
    savedItems.value = cloneItems(normalized)
    baseline.value = serializeDraft(normalized)
    loaded.value = true
    conflict.value = false
    error.value = null
  }

  function resetAll() {
    items.value = []
    savedItems.value = []
    baseline.value = ''
    version.value = 0
    loaded.value = false
    pending.value = false
    saving.value = false
    error.value = null
    conflict.value = false
    pickerOpen.value = false
    keyword.value = ''
    candidates.value = []
    searching.value = false
    searchError.value = null
  }

  async function load(channel: ContentType = activeChannel.value) {
    activeChannel.value = channel
    heroSlotCount.value = defaultSlotCount(channel)
    if (!isBackoffice.value || saving.value) return
    const request = loadRequests.begin(true)
    pending.value = true
    error.value = null
    try {
      const response = await fetchChannelHeroPicks(channel, { apiBase, signal: request.signal })
      if (!request.current()) return
      applyServerState(response)
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) {
        error.value = resolveErrorMessage(reason, t, 'admin.heroPicks.loadFailed')
      }
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function searchCandidates(rawKeyword = keyword.value) {
    if (!isBackoffice.value) return
    keyword.value = rawKeyword
    const request = searchRequests.begin(true)
    searching.value = true
    searchError.value = null
    try {
      const page = await fetchAdminContentList(
        {
          type: activeChannel.value,
          status: 'PUBLISHED',
          keyword: rawKeyword.trim() || undefined,
          page: 1,
          size: 20
        },
        { apiBase, signal: request.signal }
      )
      if (!request.current()) return
      candidates.value = page.content
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) {
        searchError.value = resolveErrorMessage(reason, t, 'admin.heroPicks.searchFailed')
      }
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
    void searchCandidates('')
  }

  function closePicker() {
    searchRequests.invalidate()
    searching.value = false
    pickerOpen.value = false
  }

  function addCandidate(candidate: AdminContentItem): boolean {
    if (saving.value || pending.value || isFull.value || pickedIdSet.value.has(candidate.id)) {
      return false
    }
    items.value = [
      ...items.value,
      {
        position: items.value.length + 1,
        articleId: candidate.id,
        title: candidate.title,
        summary: candidate.summary ?? '',
        coverUrl: candidate.coverUrl ?? null,
        authorId: candidate.authorId,
        authorUsername: candidate.authorUsername,
        authorNickname: candidate.authorNickname ?? null,
        status: candidate.status,
        visibility: 'PUBLIC',
        rating: 'GENERAL',
        available: true,
        recommendation: ''
      }
    ]
    return true
  }

  function movePick(index: number, delta: -1 | 1) {
    const target = index + delta
    if (saving.value || pending.value || index < 0 || target < 0 || index >= items.value.length || target >= items.value.length) {
      return
    }
    const next = [...items.value]
    const current = next[index]!
    next[index] = next[target]!
    next[target] = current
    items.value = next
    renumber()
  }

  function removeCandidate(articleId: string): boolean {
    if (saving.value || pending.value) return false
    const index = items.value.findIndex(item => item.articleId === articleId)
    if (index === -1) return false
    removePick(index)
    return true
  }

  function removePick(index: number) {
    if (saving.value || pending.value || index < 0 || index >= items.value.length) return
    items.value = items.value.filter((_, idx) => idx !== index)
    renumber()
  }

  function updateRecommendation(index: number, recommendation: string) {
    const current = items.value[index]
    if (!current || saving.value) return
    items.value[index] = { ...current, recommendation }
  }

  function resetDraft() {
    if (saving.value || pending.value || !loaded.value) return
    items.value = cloneItems(savedItems.value)
    error.value = null
    conflict.value = false
  }

  async function save(): Promise<boolean> {
    if (!isBackoffice.value || !loaded.value || pending.value || saving.value || conflict.value || !dirty.value) {
      return false
    }
    const channel = activeChannel.value
    const request = loadRequests.begin()
    saving.value = true
    error.value = null
    try {
      const response = await saveChannelHeroPicks(
        channel,
        {
          version: version.value,
          items: items.value.map(item => ({
            articleId: item.articleId,
            recommendation: item.recommendation
          }))
        },
        { apiBase, signal: request.signal }
      )
      if (!request.current()) return false
      applyServerState(response)
      invalidateHeroFeeds()
      feedback.success(t('admin.heroPicks.saved'))
      return true
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) {
        conflict.value = reason instanceof ApiError && reason.status === 409
        error.value = resolveErrorMessage(reason, t, 'admin.heroPicks.saveFailed')
      }
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    const currentChannel = activeChannel.value
    resetAll()
    if (autoLoad) void load(currentChannel)
  }, { flush: 'sync' })

  onMounted(() => {
    if (autoLoad) void load(activeChannel.value)
  })

  return {
    activeChannel,
    heroSlotCount,
    version,
    items,
    loaded,
    pending,
    saving,
    error,
    conflict,
    dirty,
    pickedIdSet,
    isFull,
    pickerOpen,
    keyword,
    candidates,
    searching,
    searchError,
    load,
    openPicker,
    closePicker,
    searchCandidates,
    addCandidate,
    removeCandidate,
    movePick,
    removePick,
    updateRecommendation,
    resetDraft,
    save
  }
}
