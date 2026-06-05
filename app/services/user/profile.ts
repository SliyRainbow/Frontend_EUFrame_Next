/**
 * 用户资料服务：对接 euframe-user 的 /api/users/** 端点。
 *
 * 后端契约：
 *   GET  /api/users/me           -> Result<UserProfileVO>（含敏感字段）
 *   GET  /api/users/{id}         -> Result<UserProfileVO>（已脱敏，公开）
 *   POST /api/users/me/update    -> Result<UserProfileVO>
 *
 * 设计说明：
 * - me 与 {id} 共用同一份 VO 类型；公开返回时敏感字段为 undefined。
 * - 改密码与改资料共用同一个 update 端点：只提交需要变更的字段，后端忽略 undefined。
 *   ProfileForm / PasswordForm 各自提交各自的字段子集。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'

export interface UserProfileVO {
  id: number
  nickname: string
  avatar: string | null
  banner: string | null
  bio: string | null
  ipLocation: string | null
  role: string
  createdAt: string
  level: number
  experience: number

  // 仅 /me 返回的敏感字段
  username?: string
  email?: string
  phone?: string
  qqId?: string
  balance?: number | string
  points?: number

  // 资料卡字段（仅 /me 完整返回；公开 /{id} 中私密字段会被脱敏）
  birthday?: string | null      // ISO 日期 yyyy-MM-dd
  gender?: 'MALE' | 'FEMALE' | 'SECRET' | string | null
  race?: string | null
  privacy?: 'PUBLIC' | 'FRIENDS' | 'PRIVATE' | string | null
  location?: string | null      // 用户自填属地，区别于 ipLocation

  // 三方绑定状态（仅 /me）
  qqBound?: boolean
  wxBound?: boolean

  // 社交统计（后端会计算后注入到 VO）
  followed?: boolean
  followerCount?: number
  followingCount?: number

  // 内容统计：后端 ContentStatProviderImpl 算好后通过 stats Map 返回；
  // 这里把常用字段平铺出来便于直接绑模板。注意：
  // - resourceCount = videoCount + musicCount + galleryCount + gameCount + articleCount（不含 post）
  // - postCount 单独算（动态）
  // - productCount / topicCount 当前后端**未实现**，留字段是为了未来扩展，调用方应把缺失视为 0
  likeCount?: number
  resourceCount?: number
  videoCount?: number
  musicCount?: number
  galleryCount?: number
  gameCount?: number
  articleCount?: number
  postCount?: number
  commentCount?: number
  favoriteCount?: number
  /** 商品数：后端 P2 接入电商后才会有真实值，目前固定 0 */
  productCount?: number
  /** 话题数：后端 placeholder，未实现，目前固定 0 */
  topicCount?: number
  /** 聚合统计 map（后端 stats Map 原样透传），跟平铺字段冗余但保留以便临时读到平铺没收录的 key */
  stats?: Record<string, number | boolean>
}

export interface UserUpdatePayload {
  nickname?: string
  avatar?: string
  banner?: string
  bio?: string
  qqId?: string
  email?: string
  birthday?: string | null
  gender?: string
  race?: string
  privacy?: string
  location?: string
  oldPassword?: string
  newPassword?: string
}

export interface ProfileServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  /** 不传则匿名访问；公开 /api/users/{id} 也建议带上（后端用以填充 followed 字段） */
  token?: string
}

export async function fetchCurrentUserProfile(
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<UserProfileVO>('/api/users/me', buildOptions({ apiBase: options.apiBase, token: options.token })),
    '当前用户资料加载失败'
  )
}

export async function fetchUserProfile(
  id: number | string,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<UserProfileVO>(`/api/users/${id}`, buildOptions({ apiBase: options.apiBase, token: options.token })),
    '用户资料加载失败'
  )
}

export async function updateUserProfile(
  payload: UserUpdatePayload,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<UserProfileVO>(
      '/api/users/me/update',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST', body: payload })
    ),
    '资料更新失败'
  )
}
