/**
 * 个人访问令牌（PAT）列表、签发与吊销 API 客户端。
 */
import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const personalTokens = '/api/v1/me/tokens'

export interface PersonalAccessToken {
  id: string
  name: string
  tokenPrefix: string
  createdAt: string
  expiresAt: string
  lastUsedAt: string | null
}

export interface IssuedPersonalAccessToken {
  id: string
  name: string
  token: string
  tokenPrefix: string
  createdAt: string
  expiresAt: string
}

export interface IssuePersonalTokenInput {
  name: string
  expiresInDays: number
}

export function listPersonalTokens(options: ResourceRequest) {
  return requestResource<PersonalAccessToken[]>(personalTokens, options, 'developer.tokens.loadFailed')
}

export function issuePersonalToken(input: IssuePersonalTokenInput, options: ResourceRequest) {
  return requestResource<IssuedPersonalAccessToken>(
    personalTokens,
    { ...options, method: 'POST', body: input },
    'developer.tokens.saveFailed'
  )
}

export function revokePersonalToken(id: string, options: ResourceRequest) {
  return requestNoContent(
    `${personalTokens}/${encodeURIComponent(id)}`,
    { ...options, method: 'DELETE' },
    'developer.tokens.saveFailed'
  )
}
