/**
 * 管理员用户列表 / 详情 composable。
 *
 * 列表和详情各自持有状态，异步请求绑定会话；详情还绑定当前用户 ID。
 *
 * 注意：`page` 字段是 1-indexed（与后端 query 一致），后端返回的 SpringPage.number
 * 是 0-indexed，需要在 UI 里显式做 +1 / -1 转换。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchAdminUserDetail,
  fetchAdminUsers,
  updateAdminUser,
  updateAdminUserWallet,
  type AdminUserListQuery,
  type AdminUserUpdatePayload,
  type AdminUserView,
  type AdminWalletUpdatePayload
} from '../../features/user/api/user-admin'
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
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(() => JSON.stringify([sessionKey.value, keyword.value, currentPage.value, pageSize.value]))
  watch(sessionKey, () => { page.value = null; pending.value = false; error.value = null }, { flush: 'sync' })

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  async function load(query: AdminUserListQuery = {}) {
    if (query.keyword !== undefined) keyword.value = query.keyword
    if (query.page !== undefined) currentPage.value = query.page
    if (query.size !== undefined) pageSize.value = query.size

    const request = reads.begin(true)
    pending.value = true
    error.value = null
    try {
      const result = await fetchAdminUsers(
        {
          keyword: keyword.value.trim() || undefined,
          page: currentPage.value,
          size: pageSize.value
        },
        { apiBase, signal: request.signal }
      )
      if (request.current()) page.value = result
    } catch (err) {
      if (!request.current()) return
      error.value = err
      throw err
    } finally {
      if (request.current()) pending.value = false
      request.finish()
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

export function useAdminUserDetail(userId: Readonly<Ref<string>>) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const user = ref<AdminUserView | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, userId.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)
  watch(identity, () => { user.value = null; pending.value = false; error.value = null }, { flush: 'sync' })

  async function load(id: ApiId) {
    if (String(id) !== userId.value) return false
    const request = reads.begin(true)
    pending.value = true
    error.value = null
    try {
      const result = await fetchAdminUserDetail(id, { apiBase, signal: request.signal })
      if (!request.current()) return false
      user.value = result
      return true
    } catch (err) {
      if (!request.current()) return false
      error.value = err
      throw err
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function update(id: ApiId, payload: AdminUserUpdatePayload) {
    return change(id, signal => updateAdminUser(id, payload, { apiBase, signal }))
  }

  async function adjustWallet(id: ApiId, payload: AdminWalletUpdatePayload) {
    return change(id, signal => updateAdminUserWallet(id, payload, { apiBase, signal }))
  }

  async function change(id: ApiId, save: (signal: AbortSignal) => Promise<void>) {
    if (String(id) !== userId.value) return false
    const request = writes.begin()
    try {
      await save(request.signal)
      if (!request.current()) return false
      await load(id)
      return request.current()
    } catch (err) {
      if (request.current()) throw err
      return false
    } finally { request.finish() }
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
