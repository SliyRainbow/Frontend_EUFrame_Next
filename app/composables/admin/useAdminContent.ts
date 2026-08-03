/**
 * 管理员内容审核 composable。
 *
 * 状态切换：通过 setStatus(undefined) 看全部、传 PENDING/PUBLISHED/REJECTED 看分类。
 * 审核动作完成后会自动刷新当前列表（如果当前看 PENDING，操作过的资源会自然消失）。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchAdminContentList,
  reviewAdminContent,
  type AdminContentListQuery,
  type AdminContentStatus,
  type AdminContentItem,
  type AdminReviewPayload
} from '../../services/admin/content'
import type { SpringPage } from '../../services/http'
import type { ApiId } from '../../utils/id'

const DEFAULT_SIZE = 20

export function useAdminContent() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const page = ref<SpringPage<AdminContentItem> | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  /** undefined 表示不限制状态，看全部 */
  const status = ref<AdminContentStatus | undefined>(undefined)
  const currentPage = ref(1)
  const pageSize = ref(DEFAULT_SIZE)

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  async function load(query: AdminContentListQuery = {}) {
    if (query.status !== undefined) status.value = query.status
    if (query.page !== undefined) currentPage.value = query.page
    if (query.size !== undefined) pageSize.value = query.size

    pending.value = true
    error.value = null
    try {
      page.value = await fetchAdminContentList(
        {
          status: status.value,
          page: currentPage.value,
          size: pageSize.value
        },
        { apiBase }
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  function setStatus(next: AdminContentStatus | undefined) {
    status.value = next
    currentPage.value = 1
    return load()
  }

  function goToPage(p: number) {
    currentPage.value = p
    return load()
  }

  async function review(id: ApiId, payload: AdminReviewPayload) {
    await reviewAdminContent(id, payload, { apiBase })
    await load()
  }

  return {
    items,
    page,
    status,
    currentPage,
    pageSize,
    totalElements,
    totalPages,
    pending,
    error,
    load,
    setStatus,
    goToPage,
    review
  }
}
