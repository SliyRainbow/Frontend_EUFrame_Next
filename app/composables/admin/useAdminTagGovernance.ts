import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { tagPairKeyOf } from '../../features/content/model/tag'
import type {
  AdminContentTag,
  AdminContentTagPage,
  ContentTagAliasCandidate,
  ContentTagRef
} from '../../features/content/model/tag'
import {
  addContentTagAliasByName,
  aliasContentTag,
  excludeContentTagCandidatePair,
  fetchAdminContentTags,
  fetchContentTagAliases,
  fetchContentTagCandidates,
  removeContentTagAlias,
  type AdminContentTagFilter
} from '../../features/content/api/tagAdmin'
import {
  fetchInterestOptions,
  MAX_INTEREST_OPTIONS,
  saveInterestOptions
} from '../../features/recommendation/api/interestOptionAdmin'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'

const PAGE_SIZE = 20
const CANDIDATE_LIMIT = 12

/**
 * 管理端标签与全文检索同义词治理工作台状态编排。
 *
 * 协调检索引擎健康观测、同义词推荐候选审核、规范标签合并/增补及兴趣引导词条配置，
 * 保障会话切换时的请求作用域隔离与写操作互斥。
 */
export function useAdminTagGovernance() {
  const { t } = useI18n()
  const feedback = useFeedback()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined

  const keyword = ref('')
  const filter = ref<AdminContentTagFilter>('ALL')
  const page = ref<AdminContentTagPage>({ items: [], page: 1, totalPages: 0, totalElements: 0 })
  const pending = ref(false)
  const loadError = ref<string | null>(null)
  const busyId = ref<string | null>(null)
  const aliases = ref<Record<string, ContentTagRef[]>>({})

  const options = ref<ContentTagRef[]>([])
  const optionsLoaded = ref(false)
  const savingOptions = ref(false)
  const optionIds = computed(() => new Set(options.value.map(option => option.id)))

  const candidates = ref<ContentTagAliasCandidate[]>([])
  const busyPairKey = ref<string | null>(null)

  const merging = ref<AdminContentTag | null>(null)
  const mergePending = ref(false)
  const addingAliasFor = ref<AdminContentTag | null>(null)
  const addAliasPending = ref(false)

  const hasPendingWrite = computed(() => (
    savingOptions.value
    || mergePending.value
    || addAliasPending.value
    || busyPairKey.value !== null
  ))

  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(() => JSON.stringify([sessionKey.value, keyword.value, filter.value]))
  const optionReads = useRequestScope(sessionKey)
  const aliasReads = useRequestScope(sessionKey)
  const candidateReads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)

  watch(sessionKey, () => {
    page.value = { items: [], page: 1, totalPages: 0, totalElements: 0 }
    keyword.value = ''
    filter.value = 'ALL'
    pending.value = false
    loadError.value = null
    busyId.value = null
    aliases.value = {}
    options.value = []
    optionsLoaded.value = false
    savingOptions.value = false
    candidates.value = []
    busyPairKey.value = null
    merging.value = null
    mergePending.value = false
    addingAliasFor.value = null
    addAliasPending.value = false
  }, { flush: 'sync' })

  function handleError(error: unknown) {
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  }

  async function loadTags(target = page.value.page) {
    const request = reads.begin(true)
    aliasReads.invalidate()
    busyId.value = null
    pending.value = true
    loadError.value = null
    try {
      const result = await fetchAdminContentTags({
        keyword: keyword.value,
        filter: filter.value,
        page: target,
        size: PAGE_SIZE
      }, { apiBase, signal: request.signal })
      if (!request.current()) return
      page.value = result
      aliases.value = {}
    } catch (error) {
      if (request.current()) {
        if (error instanceof ApiError) error.silent = true
        loadError.value = error instanceof Error ? error.message : t('admin.common.operationFailed')
      }
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function loadOptions() {
    if (savingOptions.value) return
    const request = optionReads.begin(true)
    optionsLoaded.value = false
    try {
      const result = await fetchInterestOptions({ apiBase, signal: request.signal })
      if (!request.current()) return
      options.value = result
      optionsLoaded.value = true
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      request.finish()
    }
  }

  async function loadCandidates() {
    const request = candidateReads.begin(true)
    try {
      const list = await fetchContentTagCandidates(CANDIDATE_LIMIT, { apiBase, signal: request.signal, silent: true })
      if (request.current()) candidates.value = list ?? []
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
    } finally {
      request.finish()
    }
  }

  async function saveOptions(next: ContentTagRef[]) {
    if (!optionsLoaded.value || hasPendingWrite.value) return
    optionReads.invalidate()
    const request = writes.begin()
    const previous = options.value
    savingOptions.value = true
    options.value = next
    try {
      const result = await saveInterestOptions(next.map(option => option.id), { apiBase, signal: request.signal })
      if (request.current()) options.value = result
    } catch (error) {
      if (!request.current()) return
      options.value = previous
      handleError(error)
    } finally {
      if (request.current()) savingOptions.value = false
      request.finish()
    }
  }

  function toggleOption(tag: AdminContentTag) {
    if (optionIds.value.has(tag.id)) {
      void saveOptions(options.value.filter(option => option.id !== tag.id))
    } else if (options.value.length < MAX_INTEREST_OPTIONS) {
      void saveOptions([...options.value, { id: tag.id, name: tag.name }])
    } else {
      feedback.error(t('admin.contentTags.options.full', { max: MAX_INTEREST_OPTIONS }))
    }
  }

  async function toggleAliases(tag: AdminContentTag) {
    if (busyId.value) return
    if (aliases.value[tag.id]) {
      const next = { ...aliases.value }
      delete next[tag.id]
      aliases.value = next
      return
    }
    busyId.value = tag.id
    const request = aliasReads.begin()
    try {
      const result = await fetchContentTagAliases(tag.id, { apiBase, signal: request.signal })
      if (request.current()) aliases.value = { ...aliases.value, [tag.id]: result }
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  async function reloadAfterSynonymMutation() {
    await Promise.all([loadTags(), loadOptions(), loadCandidates()])
  }

  async function confirmMerge(canonical: ContentTagRef) {
    const source = merging.value
    if (!source || hasPendingWrite.value) return
    const request = writes.begin()
    mergePending.value = true
    try {
      const result = await aliasContentTag(source.id, canonical.id, { apiBase, signal: request.signal })
      if (!request.current()) return
      if (merging.value === source) merging.value = null
      feedback.success({
        title: t('admin.contentTags.merge.done', {
          alias: result.alias.name, canonical: result.canonical.name, count: result.movedArticles
        })
      })
      await reloadAfterSynonymMutation()
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) mergePending.value = false
      request.finish()
    }
  }

  async function confirmAddAlias(aliasName: string) {
    const target = addingAliasFor.value
    if (!target || hasPendingWrite.value) return
    const request = writes.begin()
    addAliasPending.value = true
    try {
      const result = await addContentTagAliasByName(target.id, aliasName, { apiBase, signal: request.signal })
      if (!request.current()) return
      if (addingAliasFor.value === target) addingAliasFor.value = null
      feedback.success({
        title: t('admin.contentTags.addAliasDialog.done', {
          alias: result.alias.name, canonical: result.canonical.name, count: result.movedArticles
        })
      })
      await reloadAfterSynonymMutation()
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) addAliasPending.value = false
      request.finish()
    }
  }

  async function approveCandidate(aliasId: string, canonicalId: string) {
    if (hasPendingWrite.value) return
    const key = tagPairKeyOf(aliasId, canonicalId)
    const request = writes.begin()
    busyPairKey.value = key
    try {
      const result = await aliasContentTag(aliasId, canonicalId, { apiBase, signal: request.signal })
      if (!request.current()) return
      feedback.success({
        title: t('admin.contentTags.merge.done', {
          alias: result.alias.name, canonical: result.canonical.name, count: result.movedArticles
        })
      })
      await reloadAfterSynonymMutation()
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) busyPairKey.value = null
      request.finish()
    }
  }

  async function dismissCandidate(firstId: string, secondId: string, firstName: string, secondName: string) {
    if (hasPendingWrite.value) return
    const key = tagPairKeyOf(firstId, secondId)
    const request = writes.begin()
    busyPairKey.value = key
    try {
      await excludeContentTagCandidatePair(firstId, secondId, { apiBase, signal: request.signal })
      if (!request.current()) return
      candidates.value = candidates.value.filter(item => tagPairKeyOf(item.alias.id, item.canonical.id) !== key)
      feedback.success({ title: t('admin.contentTags.candidates.dismissedToast', { first: firstName, second: secondName }) })
      void loadCandidates()
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) busyPairKey.value = null
      request.finish()
    }
  }

  async function removeAlias(tag: ContentTagRef) {
    if (busyId.value || hasPendingWrite.value) return
    const request = writes.begin()
    busyId.value = tag.id
    try {
      await removeContentTagAlias(tag.id, { apiBase, signal: request.signal })
      if (!request.current()) return
      feedback.success({ title: t('admin.contentTags.aliasRemoved', { name: tag.name }) })
      await Promise.all([loadTags(), loadCandidates()])
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  function search(value: string) {
    keyword.value = value
    void loadTags(1)
  }

  function changeFilter(nextFilter: AdminContentTagFilter) {
    if (filter.value === nextFilter) return
    filter.value = nextFilter
    void loadTags(1)
  }

  onMounted(() => {
    void loadTags(1)
    void loadOptions()
    void loadCandidates()
  })

  return {
    apiBase,
    keyword,
    filter,
    page,
    pending,
    loadError,
    busyId,
    aliases,
    options,
    optionsLoaded,
    savingOptions,
    optionIds,
    candidates,
    busyPairKey,
    merging,
    mergePending,
    addingAliasFor,
    addAliasPending,
    hasPendingWrite,
    loadTags,
    loadOptions,
    saveOptions,
    toggleOption,
    toggleAliases,
    confirmMerge,
    confirmAddAlias,
    approveCandidate,
    dismissCandidate,
    removeAlias,
    search,
    changeFilter
  }
}
