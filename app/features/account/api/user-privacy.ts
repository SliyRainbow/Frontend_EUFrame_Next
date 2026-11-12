import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export type ProfileVisibility = 'PUBLIC' | 'FRIENDS' | 'PRIVATE'
export interface UserPrivacySettings {
  followingListPublic: boolean
  followerListPublic: boolean
  birthdayPublic: boolean
  profileVisibility: ProfileVisibility
}
interface Options { apiBase?: string; signal?: AbortSignal; fetcher?: Fetcher }
const path = '/api/users/me/privacy'

export function fetchUserPrivacy(options: Options = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<UserPrivacySettings>(path, buildOptions(options)), 'account.privacy.loadFailed', { silent: true })
}

export function updateUserPrivacy(change: Partial<UserPrivacySettings>, options: Options = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<UserPrivacySettings>(path, buildOptions({ ...options, method: 'PATCH', body: change })), 'account.privacy.saveFailed', { silent: true })
}
