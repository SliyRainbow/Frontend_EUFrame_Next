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
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { normalizeId, type ApiId } from '../../utils/id'

export interface UserProfileVO {
  id: string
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

  // 内容统计：唯一的强类型字段契约，不再同时透传动态 stats Map。
  // contentCount = video + music + gallery + game + literature，不包含论坛帖子。
  likeCount?: number
  contentCount?: number
  videoCount?: number
  musicCount?: number
  galleryCount?: number
  gameCount?: number
  literatureCount?: number
  postCount?: number
  commentCount?: number
  favoriteCount?: number
}

/** Raw API shape. IDs and image URLs are normalized before crossing the service boundary. */
export type UserProfileApiDTO = Omit<UserProfileVO, 'id' | 'avatar' | 'banner'> & {
  id: ApiId
  avatar: string | null | undefined
  banner: string | null | undefined
}

export function mapUserProfile(value: UserProfileApiDTO): UserProfileVO {
  return {
    ...value,
    id: normalizeId(value.id, 'user id'),
    avatar: safeImageUrl(value.avatar),
    banner: safeImageUrl(value.banner)
  }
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
    fetcher<UserProfileApiDTO>('/api/users/me', buildOptions({ apiBase: options.apiBase, token: options.token })),
    '当前用户资料加载失败'
  ).then(mapUserProfile)
}

export async function fetchUserProfile(
  id: ApiId,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<UserProfileApiDTO>(`/api/users/${encodeURIComponent(normalizeId(id, 'user id'))}`, buildOptions({ apiBase: options.apiBase, token: options.token })),
    '用户资料加载失败'
  ).then(mapUserProfile)
}

export async function updateUserProfile(
  payload: UserUpdatePayload,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<UserProfileApiDTO>(
      '/api/users/me/update',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST', body: payload })
    ),
    '资料更新失败'
  ).then(mapUserProfile)
}
