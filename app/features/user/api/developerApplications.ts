/**
 * 开发者 OAuth 2.0 接入应用注册、配置更新、密钥轮换与删除 API 客户端。
 */
import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const applications = '/api/v1/me/applications'

export interface DeveloperApplication {
  clientId: string
  name: string
  confidential: boolean
  redirectUris: string[]
  createdAt: string
}

export interface ApplicationCredential extends DeveloperApplication {
  clientSecret: string | null
}

export interface RegisterApplicationInput {
  name: string
  confidential: boolean
  redirectUris: string[]
}

export interface UpdateApplicationInput {
  name: string
  redirectUris: string[]
}

export function listApplications(options: ResourceRequest) {
  return requestResource<DeveloperApplication[]>(applications, options, 'developer.loadFailed')
}

export function registerApplication(input: RegisterApplicationInput, options: ResourceRequest) {
  return requestResource<ApplicationCredential>(
    applications,
    { ...options, method: 'POST', body: input },
    'developer.saveFailed'
  )
}

export function updateApplication(id: string, input: UpdateApplicationInput, options: ResourceRequest) {
  return requestResource<DeveloperApplication>(
    `${applications}/${encodeURIComponent(id)}`,
    { ...options, method: 'PUT', body: input },
    'developer.saveFailed'
  )
}

export function rotateApplicationSecret(id: string, options: ResourceRequest) {
  return requestResource<ApplicationCredential>(
    `${applications}/${encodeURIComponent(id)}/secret`,
    { ...options, method: 'POST' },
    'developer.saveFailed'
  )
}

export function deleteApplication(id: string, options: ResourceRequest) {
  return requestNoContent(
    `${applications}/${encodeURIComponent(id)}`,
    { ...options, method: 'DELETE' },
    'developer.saveFailed'
  )
}
