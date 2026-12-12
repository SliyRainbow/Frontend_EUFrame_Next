import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const authorizations = '/api/v1/me/authorizations'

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
