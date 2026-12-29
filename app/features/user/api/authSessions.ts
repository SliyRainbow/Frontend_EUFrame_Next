/**
 * 当前账号活跃登录会话查询与远程下线 API 客户端。
 */
import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const authSessionsBase = '/api/v1/auth/sessions'

export type SessionClientChannel = 'WEB' | 'NATIVE'

export interface ActiveSession {
  id: string
  familyId: string
  clientChannel: SessionClientChannel
  issuedAt: string
  expiresAt: string
  current: boolean
}

export function listActiveSessions(options: ResourceRequest = {}) {
  return requestResource<ActiveSession[]>(authSessionsBase, options, 'account.security.sessions.loadFailed')
}

export function revokeActiveSession(sessionId: string, options: ResourceRequest = {}) {
  return requestNoContent(
    `${authSessionsBase}/${encodeURIComponent(sessionId)}`,
    { ...options, method: 'DELETE' },
    'account.security.sessions.revokeFailed'
  )
}

export function revokeOtherActiveSessions(options: ResourceRequest = {}) {
  return requestNoContent(
    `${authSessionsBase}/others`,
    { ...options, method: 'DELETE' },
    'account.security.sessions.revokeOthersFailed'
  )
}
