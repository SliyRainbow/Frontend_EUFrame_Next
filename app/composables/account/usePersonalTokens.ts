/**
 * 个人访问令牌（PAT）列表加载、一次性签发回显与吊销状态编排。
 */
import { onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  issuePersonalToken,
  listPersonalTokens,
  revokePersonalToken,
  type IssuedPersonalAccessToken,
  type PersonalAccessToken
} from '../../features/user/api/personalTokens'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { resolveErrorMessage } from '../../utils/errorMessage'

export function usePersonalTokens() {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const { sessionKey, isAuthenticated } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const tokens = ref<PersonalAccessToken[]>([])
  const issuedToken = ref<IssuedPersonalAccessToken | null>(null)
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
      const result = await listPersonalTokens({ apiBase, signal: request.signal })
      if (request.current()) tokens.value = result
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) loadError.value = resolveErrorMessage(error, t, 'developer.tokens.loadFailed')
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function issue(name: string, expiresInDays: number) {
    if (saving.value || !isAuthenticated.value) return false
    const request = writes.begin()
    saving.value = true
    saveError.value = ''
    try {
      const created = await issuePersonalToken({ name, expiresInDays }, { apiBase, signal: request.signal })
      if (!request.current()) return false
      issuedToken.value = created
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) saveError.value = resolveErrorMessage(error, t, 'developer.tokens.saveFailed')
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  async function revoke(id: string) {
    if (saving.value || !isAuthenticated.value) return false
    const request = writes.begin()
    saving.value = true
    saveError.value = ''
    try {
      await revokePersonalToken(id, { apiBase, signal: request.signal })
      if (!request.current()) return false
      if (issuedToken.value?.id === id) issuedToken.value = null
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) saveError.value = resolveErrorMessage(error, t, 'developer.tokens.saveFailed')
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    tokens.value = []
    issuedToken.value = null
    saving.value = false
    saveError.value = ''
    loadError.value = ''
    if (import.meta.client) void load()
  }, { flush: 'sync' })

  onMounted(load)
  return { tokens, issuedToken, loading, saving, loadError, saveError, load, issue, revoke }
}
