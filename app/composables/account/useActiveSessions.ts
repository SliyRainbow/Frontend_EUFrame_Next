/**
 * 账号安全页活跃登录会话列表加载与单会话/其他设备统一下线状态编排。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  listActiveSessions,
  revokeActiveSession,
  revokeOtherActiveSessions,
  type ActiveSession
} from '../../features/user/api/authSessions'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'
import { resolveErrorMessage } from '../../utils/errorMessage'

export function useActiveSessions() {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const { sessionKey, isAuthenticated } = useAuthSession()
  const feedback = useFeedback()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)

  const sessions = ref<ActiveSession[]>([])
  const loading = ref(true)
  const loadError = ref('')
  const revokingId = ref<string | null>(null)
  const revokingOthers = ref(false)
  const actionError = ref('')
  const actionSuccess = ref('')

  const sortedSessions = computed(() =>
    [...sessions.value].sort((a, b) => {
      if (a.current !== b.current) return a.current ? -1 : 1
      return Date.parse(b.issuedAt) - Date.parse(a.issuedAt)
    })
  )

  const otherSessionsCount = computed(() => sessions.value.filter(item => !item.current).length)
  const hasOtherSessions = computed(() => otherSessionsCount.value > 0)
  const actionBusy = computed(() => revokingId.value !== null || revokingOthers.value)

  async function load() {
    if (!isAuthenticated.value) {
      loading.value = false
      return
    }
    const request = reads.begin(true)
    loading.value = true
    loadError.value = ''
    try {
      const result = await listActiveSessions({ apiBase, signal: request.signal })
      if (request.current()) sessions.value = result
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) loadError.value = resolveErrorMessage(error, t, 'account.security.sessions.loadFailed')
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function revokeSession(sessionId: string): Promise<boolean> {
    if (actionBusy.value || !isAuthenticated.value) return false
    const request = writes.begin()
    revokingId.value = sessionId
    actionError.value = ''
    actionSuccess.value = ''
    try {
      await revokeActiveSession(sessionId, { apiBase, signal: request.signal })
      if (!request.current()) return false
      sessions.value = sessions.value.filter(item => item.id !== sessionId)
      const message = t('account.security.sessions.revokeSuccess')
      actionSuccess.value = message
      feedback.success(message)
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) {
        actionError.value = resolveErrorMessage(error, t, 'account.security.sessions.revokeFailed')
      }
      return false
    } finally {
      if (request.current()) revokingId.value = null
      request.finish()
    }
  }

  async function revokeOtherSessions(): Promise<boolean> {
    if (actionBusy.value || !isAuthenticated.value) return false
    const request = writes.begin()
    revokingOthers.value = true
    actionError.value = ''
    actionSuccess.value = ''
    try {
      await revokeOtherActiveSessions({ apiBase, signal: request.signal })
      if (!request.current()) return false
      sessions.value = sessions.value.filter(item => item.current)
      const message = t('account.security.sessions.revokeOthersSuccess')
      actionSuccess.value = message
      feedback.success(message)
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) {
        actionError.value = resolveErrorMessage(error, t, 'account.security.sessions.revokeOthersFailed')
      }
      return false
    } finally {
      if (request.current()) revokingOthers.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    sessions.value = []
    revokingId.value = null
    revokingOthers.value = false
    actionError.value = ''
    actionSuccess.value = ''
    loadError.value = ''
    if (import.meta.client) void load()
  }, { flush: 'sync' })

  onMounted(load)

  return {
    sessions,
    sortedSessions,
    otherSessionsCount,
    hasOtherSessions,
    loading,
    loadError,
    revokingId,
    revokingOthers,
    actionBusy,
    actionError,
    actionSuccess,
    load,
    revokeSession,
    revokeOtherSessions
  }
}
