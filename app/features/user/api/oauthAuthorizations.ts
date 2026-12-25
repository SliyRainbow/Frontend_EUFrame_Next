/**
 * OAuth 2.0 授权同意管理与授权请求校验 API 客户端。
 */
import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const authorizations = '/api/v1/me/authorizations'

const FORBIDDEN_REDIRECT_PROTOCOLS = new Set([
  'javascript:',
  'data:',
  'file:',
  'vbscript:',
  'blob:',
  'about:',
  'mailto:',
  'tel:',
  'ws:',
  'wss:',
  'ftp:',
  'jar:',
  'view-source:'
])

/**
 * 校验服务端返回的 `redirectTo` 是否严格落于已通过白名单核验的 `expectedRedirectUri` 目标，
 * 阻断危险协议头、片段注入或跨源篡改。
 */
export function isVerifiedOAuthRedirectTarget(redirectTo: string, expectedRedirectUri: string): boolean {
  const candidate = redirectTo.trim()
  const expectedRaw = expectedRedirectUri.trim()
  if (!candidate || !expectedRaw || candidate.includes('#') || expectedRaw.includes('#')) {
    return false
  }
  try {
    const target = new URL(candidate)
    const expected = new URL(expectedRaw)
    const protocol = target.protocol.toLowerCase()
    if (FORBIDDEN_REDIRECT_PROTOCOLS.has(protocol)) return false
    if (target.username || target.password) return false
    return protocol === expected.protocol.toLowerCase()
      && target.host === expected.host
      && target.pathname === expected.pathname
  } catch {
    return false
  }
}

export interface AuthorizedOAuthApplication {
  clientId: string
  applicationName: string
  ownerUsername: string
  ownerNickname: string
  authorizedAt: string
  lastUsedAt: string | null
}

export interface OAuthInspectQuery {
  clientId: string
  redirectUri: string
  responseType: string
  codeChallenge: string
  codeChallengeMethod: string
}

export interface OAuthAuthorizationPrompt {
  clientId: string
  applicationName: string
  ownerUsername: string
  ownerNickname: string
  redirectUri: string
  previouslyAuthorized: boolean
}

export interface OAuthDecisionInput extends OAuthInspectQuery {
  state?: string
  approved: boolean
}

export interface OAuthDecisionResult {
  redirectTo: string
}

export function listAuthorizedApplications(options: ResourceRequest) {
  return requestResource<AuthorizedOAuthApplication[]>(authorizations, options, 'developer.authorized.loadFailed')
}

export function inspectOAuthAuthorization(query: OAuthInspectQuery, options: ResourceRequest) {
  return requestResource<OAuthAuthorizationPrompt>(
    `${authorizations}/requests`,
    { ...options, query: { ...query } },
    'developer.oauth.invalidRequest'
  )
}

export function decideOAuthAuthorization(input: OAuthDecisionInput, options: ResourceRequest) {
  return requestResource<OAuthDecisionResult>(
    authorizations,
    { ...options, method: 'POST', body: input },
    'developer.oauth.decisionFailed'
  )
}

export function revokeAuthorizedApplication(clientId: string, options: ResourceRequest) {
  return requestNoContent(
    `${authorizations}/${encodeURIComponent(clientId)}`,
    { ...options, method: 'DELETE' },
    'developer.authorized.revokeFailed'
  )
}
