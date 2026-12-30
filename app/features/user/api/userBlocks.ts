import { buildOptions, getDefaultFetcher, requestNoContent, unwrap, type Fetcher } from '../../../services/http'

export interface BlockedUserItem {
  userId: string
  username: string
  nickname: string
  avatar: string
  blockedAt: string | null
}

interface BlockRequestOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
}

export function fetchBlockedUsers(options: BlockRequestOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<BlockedUserItem[]>('/api/v1/me/blocks', buildOptions(options)),
    'api.account.fetchBlockedUsers',
    { silent: true }
  )
}

export function fetchBlockStatus(targetUserId: string, options: BlockRequestOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<{ blocked: boolean }>(`/api/v1/me/blocks/${encodeURIComponent(targetUserId)}`, buildOptions(options)),
    'api.account.fetchBlockStatus',
    { silent: true }
  )
}

export function blockUser(targetUserId: string, options: BlockRequestOptions = {}): Promise<void> {
  return requestNoContent(
    `/api/v1/me/blocks/${encodeURIComponent(targetUserId)}`,
    {
      ...options,
      method: 'PUT'
    },
    'api.account.blockUser'
  )
}

export function unblockUser(targetUserId: string, options: BlockRequestOptions = {}): Promise<void> {
  return requestNoContent(
    `/api/v1/me/blocks/${encodeURIComponent(targetUserId)}`,
    {
      ...options,
      method: 'DELETE'
    },
    'api.account.unblockUser'
  )
}
