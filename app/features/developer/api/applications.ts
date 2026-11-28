import { requestNoContent, requestResource, type ResourceRequest } from '../../../services/http'

const applications = '/api/v1/me/applications'

export interface DeveloperApplication {
  clientId: string
  name: string
  createdAt: string
}

export interface ApplicationCredential {
  clientId: string
  clientSecret: string
}

export function listApplications(options: ResourceRequest) {
  return requestResource<DeveloperApplication[]>(applications, options, 'developer.loadFailed')
}

export function registerApplication(name: string, options: ResourceRequest) {
  return requestResource<ApplicationCredential>(applications, { ...options, method: 'POST', body: { name } }, 'developer.saveFailed')
}

export function rotateApplicationSecret(id: string, options: ResourceRequest) {
  return requestResource<ApplicationCredential>(`${applications}/${encodeURIComponent(id)}/secret`, { ...options, method: 'POST' }, 'developer.saveFailed')
}

export function deleteApplication(id: string, options: ResourceRequest) {
  return requestNoContent(`${applications}/${encodeURIComponent(id)}`, { ...options, method: 'DELETE' }, 'developer.saveFailed')
}
