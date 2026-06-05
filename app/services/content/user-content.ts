/**
 * 用户内容服务：用户主页 4 个 tab 的真实数据接口。
 *
 * 后端契约：
 *   GET /api/content/resources/user/{userId}                  Result<Page<Resource>>
 *     - 查询参数 type 可选（VIDEO/MUSIC/GALLERY/GAME/LITERATURE/POST）
 *     - 不传 type 默认返回所有类型
 *   GET /api/content/resources/user/{userId}/favorites        Result<Page<Resource>>
 *   GET /api/users/{userId}/comments                          Result<Page<UserCommentMap>>
 *
 * 分页：page 1-indexed（前端友好），size 默认 20。
 *
 * 注意作品 tab vs 帖子 tab 的语义：
 *   - works  = type 不传 + 客户端过滤掉 POST（前端过滤）。或者后端日后新增 ?excludeType=POST
 *     现在的简单做法：works 拉默认列表，前端把 type=POST 的过滤掉
 *   - posts  = type=POST，单独走一遍
 *
 * 评论 tab 的字段不同，每条是 Map：
 *   { id, content, createTime, resourceId, resourceTitle, resourceType, resourceCover? }
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../http'
import type { ResourceListDTO } from './resource-feed'

// 后端 /resources/user/* 端点返回的是 Resource 实体，字段名跟 ResourceListDTO 略有不同——
// 但前端 mapper 都接受这种宽松形状，复用 ResourceListDTO 类型即可。
export type UserResourceVO = ResourceListDTO

export interface UserCommentVO {
  id: number
  content: string
  createTime: string
  resourceId: number
  resourceTitle: string
  resourceType: string
  resourceCover?: string | null
}

export interface UserContentRequest {
  page?: number
  size?: number
  /** Resource type 过滤：'VIDEO' | 'MUSIC' | 'GALLERY' | 'GAME' | 'LITERATURE' | 'POST'，不传返回全部 */
  type?: string
}

export interface UserContentServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

/** 用户发布的资源列表（作品 / 帖子共用，靠 type 区分） */
export async function fetchUserResources(
  userId: number | string,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserResourceVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserResourceVO>>(
      `/api/content/resources/user/${userId}`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size, type: request.type }
      })
    ),
    '用户作品加载失败'
  )
}

/** 用户收藏的资源列表 */
export async function fetchUserFavorites(
  userId: number | string,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserResourceVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserResourceVO>>(
      `/api/content/resources/user/${userId}/favorites`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size }
      })
    ),
    '用户收藏加载失败'
  )
}

/** 用户发布的评论列表，每条带关联资源信息 */
export async function fetchUserComments(
  userId: number | string,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserCommentVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<UserCommentVO>>(
      `/api/users/${userId}/comments`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size }
      })
    ),
    '用户评论加载失败'
  )
}
