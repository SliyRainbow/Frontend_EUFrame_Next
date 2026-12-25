/**
 * 用户已授权的第三方/官方 OAuth 2.0 应用查询与整族撤销状态编排。
 */
import { onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  listAuthorizedApplications,
  revokeAuthorizedApplication,
  type AuthorizedOAuthApplication
} from '../../features/user/api/oauthAuthorizations'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { resolveErrorMessage } from '../../utils/errorMessage'

export function useAuthorizedApplications() {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const { sessionKey, isAuthenticated } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const authorizedApps = ref<AuthorizedOAuthApplication[]>([])
  const loading = ref(true)
  const saving = ref(false)
  const loadError = ref('')
  const saveError = ref('')

  async function load() {
    if (!isAuthenticated.value) return
    const request = reads.begin(true)
    loading.value = true
    loadError.value = ''
    try {
      const result = await listAuthorizedApplications({ apiBase, signal: request.signal })
      if (request.current()) authorizedApps.value = result
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) loadError.value = resolveErrorMessage(error, t, 'developer.authorized.loadFailed')
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function revoke(clientId: string) {
    if (saving.value || !isAuthenticated.value) return false
    const request = writes.begin()
    saving.value = true
    saveError.value = ''
    try {
      await revokeAuthorizedApplication(clientId, { apiBase, signal: request.signal })
      if (!request.current()) return false
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) saveError.value = resolveErrorMessage(error, t, 'developer.authorized.revokeFailed')
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    authorizedApps.value = []
    saving.value = false
    saveError.value = ''
    loadError.value = ''
    if (import.meta.client) void load()
  }, { flush: 'sync' })

  onMounted(load)
  return { authorizedApps, loading, saving, loadError, saveError, load, revoke }
}
