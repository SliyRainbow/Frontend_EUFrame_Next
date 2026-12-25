import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  createAdminForumTag,
  deleteAdminForumTag,
  fetchAdminForumTags,
  mergeAdminForumTag,
  pinAdminForumTag,
  purgeUnusedAdminForumTags,
  renameAdminForumTag,
  type AdminForumTagFilter,
  type AdminForumTagItem,
  type AdminForumTagPage
} from '../../features/forum/api/admin'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'

const PAGE_SIZE = 20

/**
 * 社区论坛 · 话题与标签治理工作台状态编排（`/admin/forum/tags`）。
 *
 * 协调 `#话题 (TOPIC)`、`帖子标签 (TAG)` 与 `空置词条 (UNUSED)` 三类视图的服务端检索分页，
 * 以及官方推荐话题新建/置顶、错词重命名、同义合并、摘除删除与零引用空置项批量清理。
 */
export function useAdminForumTags() {
  const { t } = useI18n()
  const feedback = useFeedback()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined

  const filter = ref<AdminForumTagFilter>('TOPIC')
  const keyword = ref('')
  const page = ref<AdminForumTagPage>({ items: [], page: 1, totalPages: 0, totalElements: 0 })
  const pending = ref(false)
  const loadError = ref<string | null>(null)
  const busyId = ref<string | null>(null)

  const formMode = ref<'create' | 'rename' | null>(null)
  const formTarget = ref<AdminForumTagItem | null>(null)
  const formSubmitting = ref(false)

  const merging = ref<AdminForumTagItem | null>(null)
  const mergeSubmitting = ref(false)

  const deleting = ref<AdminForumTagItem | null>(null)
  const deleteSubmitting = ref(false)

  const purgeConfirmOpen = ref(false)
  const purgeSubmitting = ref(false)

  const hasPendingWrite = computed(() => (
    formSubmitting.value
    || mergeSubmitting.value
    || deleteSubmitting.value
    || purgeSubmitting.value
    || busyId.value !== null
  ))

  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(() => JSON.stringify([sessionKey.value, filter.value, keyword.value]))
  const writes = useRequestScope(sessionKey)

  watch(sessionKey, () => {
    filter.value = 'TOPIC'
    keyword.value = ''
    page.value = { items: [], page: 1, totalPages: 0, totalElements: 0 }
    pending.value = false
    loadError.value = null
    busyId.value = null
    formMode.value = null
    formTarget.value = null
    formSubmitting.value = false
    merging.value = null
    mergeSubmitting.value = false
    deleting.value = null
    deleteSubmitting.value = false
    purgeConfirmOpen.value = false
    purgeSubmitting.value = false
  }, { flush: 'sync' })

  function handleError(error: unknown) {
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  }

  async function loadTags(targetPage = page.value.page) {
    const request = reads.begin(true)
    pending.value = true
    loadError.value = null
    try {
      const result = await fetchAdminForumTags({
        filter: filter.value,
        keyword: keyword.value,
        page: Math.max(1, targetPage),
        size: PAGE_SIZE
      }, { apiBase, signal: request.signal })
      if (!request.current()) return
      page.value = result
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

  function nextPageAfterRemoval(): number {
    if (page.value.items.length <= 1 && page.value.page > 1) {
      return page.value.page - 1
    }
    return page.value.page
  }

  function openCreateTopic() {
    if (hasPendingWrite.value) return
    formTarget.value = null
    formMode.value = 'create'
  }

  function openRename(item: AdminForumTagItem) {
    if (hasPendingWrite.value) return
    formTarget.value = item
    formMode.value = 'rename'
  }

  function closeForm() {
    if (formSubmitting.value) return
    formMode.value = null
    formTarget.value = null
  }

  async function submitForm(payload: { name: string, pinned: boolean }) {
    if (!formMode.value || hasPendingWrite.value) return
    const mode = formMode.value
    const target = formTarget.value
    const request = writes.begin()
    formSubmitting.value = true
    try {
      if (mode === 'create') {
        const created = await createAdminForumTag({
          kind: 'TOPIC',
          name: payload.name,
          pinned: payload.pinned
        }, { apiBase, signal: request.signal })
        if (!request.current()) return
        formMode.value = null
        formTarget.value = null
        feedback.success({ title: t('admin.forum.tags.toasts.created', { name: created.name }) })
        if (filter.value !== 'TOPIC') {
          filter.value = 'TOPIC'
        }
        await loadTags(1)
      } else if (target) {
        const updated = await renameAdminForumTag(target.id, payload.name, { apiBase, signal: request.signal })
        if (!request.current()) return
        formMode.value = null
        formTarget.value = null
        feedback.success({ title: t('admin.forum.tags.toasts.renamed', { name: updated.name }) })
        await loadTags(page.value.page)
      }
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) formSubmitting.value = false
      request.finish()
    }
  }

  async function togglePin(item: AdminForumTagItem) {
    if (item.kind !== 'TOPIC' || hasPendingWrite.value) return
    const nextPinned = !item.pinned
    const request = writes.begin()
    busyId.value = item.id
    try {
      const updated = await pinAdminForumTag(item.id, nextPinned, { apiBase, signal: request.signal })
      if (!request.current()) return
      feedback.success({
        title: t(updated.pinned ? 'admin.forum.tags.toasts.pinned' : 'admin.forum.tags.toasts.unpinned', {
          name: updated.name
        })
      })
      await loadTags(filter.value === 'UNUSED' && updated.pinned ? nextPageAfterRemoval() : page.value.page)
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  async function confirmMerge(target: { id: string, name: string }) {
    const source = merging.value
    if (!source || hasPendingWrite.value) return
    const request = writes.begin()
    mergeSubmitting.value = true
    try {
      const result = await mergeAdminForumTag(source.id, target.id, { apiBase, signal: request.signal })
      if (!request.current()) return
      if (merging.value?.id === source.id) merging.value = null
      feedback.success({
        title: t('admin.forum.tags.toasts.merged', {
          source: result.sourceName,
          target: result.target.name,
          count: result.affectedTopics
        })
      })
      await loadTags(nextPageAfterRemoval())
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) mergeSubmitting.value = false
      request.finish()
    }
  }

  async function confirmDelete() {
    const target = deleting.value
    if (!target || hasPendingWrite.value) return
    const request = writes.begin()
    deleteSubmitting.value = true
    try {
      await deleteAdminForumTag(target.id, { apiBase, signal: request.signal })
      if (!request.current()) return
      if (deleting.value?.id === target.id) deleting.value = null
      feedback.success({ title: t('admin.forum.tags.toasts.deleted', { name: target.name }) })
      await loadTags(nextPageAfterRemoval())
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) deleteSubmitting.value = false
      request.finish()
    }
  }

  async function confirmPurgeUnused() {
    if (hasPendingWrite.value) return
    const request = writes.begin()
    purgeSubmitting.value = true
    try {
      const result = await purgeUnusedAdminForumTags({ apiBase, signal: request.signal })
      if (!request.current()) return
      purgeConfirmOpen.value = false
      feedback.success({ title: t('admin.forum.tags.toasts.purged', { count: result.deletedCount }) })
      await loadTags(1)
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) purgeSubmitting.value = false
      request.finish()
    }
  }

  function changeFilter(nextFilter: AdminForumTagFilter) {
    if (filter.value === nextFilter) return
    filter.value = nextFilter
    void loadTags(1)
  }

  function search(value: string) {
    keyword.value = value
    void loadTags(1)
  }

  onMounted(() => {
    void loadTags(1)
  })

  return {
    apiBase,
    filter,
    keyword,
    page,
    pending,
    loadError,
    busyId,
    formMode,
    formTarget,
    formSubmitting,
    merging,
    mergeSubmitting,
    deleting,
    deleteSubmitting,
    purgeConfirmOpen,
    purgeSubmitting,
    hasPendingWrite,
    loadTags,
    openCreateTopic,
    openRename,
    closeForm,
    submitForm,
    togglePin,
    confirmMerge,
    confirmDelete,
    confirmPurgeUnused,
    changeFilter,
    search
  }
}
