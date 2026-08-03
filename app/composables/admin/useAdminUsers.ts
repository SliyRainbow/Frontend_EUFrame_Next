/**
 * 管理员用户列表 / 详情 composable。
 *
 * 列表 + 详情合在一起是因为详情页同样需要 reload 触发更新，且共用 update / wallet
 * 写操作；分两个 composable 反而要在页面间互传 ref。
 *
 * 注意：`page` 字段是 1-indexed（与后端 query 一致），后端返回的 SpringPage.number
 * 是 0-indexed，需要在 UI 里显式做 +1 / -1 转换。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchAdminUserDetail,
  fetchAdminUsers,
  updateAdminUser,
  updateAdminUserWallet,
  type AdminUserListQuery,
  type AdminUserUpdatePayload,
  type AdminUserView,
  type AdminWalletUpdatePayload
} from '../../services/admin/users'
import type { SpringPage } from '../../services/http'
import type { ApiId } from '../../utils/id'

const DEFAULT_SIZE = 20

export function useAdminUsers() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const page = ref<SpringPage<AdminUserView> | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  const keyword = ref('')
  const currentPage = ref(1)
  const pageSize = ref(DEFAULT_SIZE)

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  async function load(query: AdminUserListQuery = {}) {
    if (query.keyword !== undefined) keyword.value = query.keyword
    if (query.page !== undefined) currentPage.value = query.page
    if (query.size !== undefined) pageSize.value = query.size

    pending.value = true
    error.value = null
    try {
      page.value = await fetchAdminUsers(
        {
          keyword: keyword.value.trim() || undefined,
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

  function search(term: string) {
    keyword.value = term
    currentPage.value = 1
    return load()
  }

  function goToPage(p: number) {
    currentPage.value = p
    return load()
  }

  return {
    items,
    page,
    keyword,
    currentPage,
    pageSize,
    totalElements,
    totalPages,
    pending,
    error,
    load,
    search,
    goToPage
  }
}

export function useAdminUserDetail() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const user = ref<AdminUserView | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  async function load(id: ApiId) {
    pending.value = true
    error.value = null
    try {
      user.value = await fetchAdminUserDetail(id, { apiBase })
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  async function update(id: ApiId, payload: AdminUserUpdatePayload) {
    await updateAdminUser(id, payload, { apiBase })
    await load(id)
  }

  async function adjustWallet(id: ApiId, payload: AdminWalletUpdatePayload) {
    await updateAdminUserWallet(id, payload, { apiBase })
    await load(id)
  }

  return {
    user,
    pending,
    error,
    load,
    update,
    adjustWallet
  }
}
