/**
 * 关注服务：对接 euframe-user 的关注关系端点。
 *
 * 后端契约：
 *   POST /api/users/{id}/follow              -> Result<{ followed: boolean }>（toggle 语义）
 *   GET  /api/users/{id}/followers?page&size -> Result<SpringPage<UserProfileVO>>
 *   GET  /api/users/{id}/following?page&size -> Result<SpringPage<UserProfileVO>>
 *
 * 分页：page 1-indexed（前端友好），size 默认 20。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../http'
import type { UserProfileVO } from './profile'

export interface FollowToggleResult {
  followed: boolean
}

export interface FollowServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  /** 列表接口允许匿名访问；toggle 必须带 token */
  token?: string
}

export interface FollowListRequest {
  page?: number
  size?: number
}

export async function toggleFollow(
  id: number | string,
  options: FollowServiceOptions = {}
): Promise<FollowToggleResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<FollowToggleResult>(
      `/api/users/${id}/follow`,
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST' })
    ),
    '关注操作失败'
  )
}

export async function fetchFollowers(
  id: number | string,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserProfileVO>>(
      `/api/users/${id}/followers`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    '粉丝列表加载失败'
  )
}

export async function fetchFollowing(
  id: number | string,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserProfileVO>>(
      `/api/users/${id}/following`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    '关注列表加载失败'
  )
}
