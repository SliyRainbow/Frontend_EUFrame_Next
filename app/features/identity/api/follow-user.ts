import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export interface FollowUserOptions {
  apiBase?: string
  authToken?: string
  fetcher?: Fetcher
}

export async function toggleUserFollow(userId: string, options: FollowUserOptions = {}): Promise<{ followed: boolean }> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<{ followed: boolean }>(
    `/api/users/${encodeURIComponent(userId)}/follow`,
    buildOptions({ apiBase: options.apiBase, token: options.authToken, method: 'POST' })
  ), '关注操作失败')
}
