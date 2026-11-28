/**
 * 关注服务：对接 euframe-user 的关注关系端点。
 *
 * 后端契约：
 *   PUT    /api/v1/users/{id}/follow            -> ApiData<{ followed: true }>（关注，幂等）
 *   DELETE /api/v1/users/{id}/follow            -> ApiData<{ followed: false }>（取消关注，幂等）
 *   GET  /api/v1/users/{id}/followers?page&size -> ApiData<SpringPage<UserProfileVO>>
 *   GET  /api/v1/users/{id}/following?page&size -> ApiData<SpringPage<UserProfileVO>>
 *
 * 分页：page 1-indexed（前端友好），size 默认 20。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { mapUserProfile, type UserProfileApiDTO, type UserProfileVO } from './profile'
import { normalizeId, type ApiId } from '../../../utils/id'

export interface FollowResult {
  followed: boolean
}

export interface FollowServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  /** 列表接口允许匿名访问；关注、取消关注必须登录 */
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

/**
 * 按意图设置关注关系：active 为 true 关注、false 取消关注，重复调用结果不变。
 *
 * 没有「翻转」：翻转依赖页面上的状态是最新的，稍一过时（比如在另一个标签页里取关过），
 * 「取消关注」就会变成重新关注。调用方按按钮上显示的状态说清楚要哪一种。
 */
export async function setFollowing(
  id: ApiId,
  active: boolean,
  options: FollowServiceOptions = {}
): Promise<FollowResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<FollowResult>(
      `/api/v1/users/${encodeURIComponent(normalizeId(id, 'user id'))}/follow`,
      buildOptions({ apiBase: options.apiBase, token: options.token, method: active ? 'PUT' : 'DELETE' })
    ),
    active ? 'api.user.follow' : 'api.user.unfollow'
  )
}

export async function fetchFollowers(
  id: ApiId,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SpringPage<UserProfileApiDTO>>(
      `/api/v1/users/${encodeURIComponent(normalizeId(id, 'user id'))}/followers`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.user.fetchFollowers'
  ).then(mapProfilePage)
}

export async function fetchFollowing(
  id: ApiId,
  request: FollowListRequest = {},
  options: FollowServiceOptions = {}
): Promise<SpringPage<UserProfileVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SpringPage<UserProfileApiDTO>>(
      `/api/v1/users/${encodeURIComponent(normalizeId(id, 'user id'))}/following`,
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.user.fetchFollowing'
  ).then(mapProfilePage)
}
