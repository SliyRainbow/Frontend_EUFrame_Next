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
import { mapUserProfile, type UserProfileApiDTO, type UserProfileVO } from './profile'
import { normalizeId, type ApiId } from '../../utils/id'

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

function mapProfilePage(page: SpringPage<UserProfileApiDTO>): SpringPage<UserProfileVO> {
  return {
    ...page,
    content: (page.content ?? []).map(mapUserProfile)
  }
}

export async function toggleFollow(
  id: ApiId,
  options: FollowServiceOptions = {}
): Promise<FollowToggleResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<FollowToggleResult>(
      `/api/users/${encodeURIComponent(normalizeId(id, 'user id'))}/follow`,
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST' })
    ),
    '关注操作失败'
  )
}

export async function fetchFollowers(
  id: ApiId,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserProfileApiDTO>>(
      `/api/users/${encodeURIComponent(normalizeId(id, 'user id'))}/followers`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    '粉丝列表加载失败'
  ).then(mapProfilePage)
}

export async function fetchFollowing(
  id: ApiId,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserProfileApiDTO>>(
      `/api/users/${encodeURIComponent(normalizeId(id, 'user id'))}/following`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    '关注列表加载失败'
  ).then(mapProfilePage)
}
