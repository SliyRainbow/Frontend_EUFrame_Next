/**
 * 本人及公开用户资料的 API 与映射。
 *
 * 公开响应仅包含获准披露的字段，资料和密码更新提交显式修改项；邮箱变更使用独立验证流程。
 */
import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { safeImageUrl } from '../../../utils/safeUrl'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapAppearance, type AppearanceApiView } from '../../decoration/api/decoration'
import type { Appearance } from '../../decoration/model/decoration'
import { mapActiveTheme, type ActiveThemeApiView } from '../../theme/api/theme'
import type { ThemeSettings } from '../../theme/model/settings'

/** 账号状态：ACTIVE 以外是封禁或系统占位账号（承接老站游客评论的「历史访客」），没有公开主页 */
export type AccountStanding = 'ACTIVE' | 'BANNED' | 'SYSTEM'

export interface UserProfileStorefront {
  merchantId: string
  shopName: string
  activeProductCount: number
}

export interface UserProfileStorefrontApiDTO {
  merchantId: ApiId
  shopName?: string | null
  activeProductCount?: number | string | null
}

export interface UserProfileVO {
  id: string
  /** 公开资料接口总会带；缺省按 ACTIVE（/me 只会是本人，而本人能登录就一定是正常账号） */
  standing?: AccountStanding
  nickname: string
  avatar: string | null
  banner: string | null
  bio: string | null
  ipLocation: string | null
  role: string
  createdAt: string
  level: number
  experience: number
  /** 穿着的装扮：头像框、头衔。封禁与系统占位账号没有 */
  decorations?: Appearance | null
  /** 本人正在用的主题，只有 /me 带；没做过、停用着为 null */
  theme?: ThemeSettings | null

  // 仅 /me 返回的敏感字段
  username?: string
  email?: string
  phone?: string
  qqId?: string
  balance?: number | string
  points?: string | number

  // 资料卡字段（仅 /me 完整返回；公开 /{id} 中私密字段会被脱敏）
  birthday?: string | null      // ISO 日期 yyyy-MM-dd
  birthdayMonthDay?: string | null // 公开资料只提供获准展示的 MM-dd，永不包含年份。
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
  followerListVisible?: boolean
  followingListVisible?: boolean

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

  // 三种收藏各自独立下发，后端不合成总数：展示层有时要总数（账户中心统计行），
  // 有时要分项（收藏列表的分类 tab）。要总数时用 totalFavoriteCount()。
  /** 收藏的作品数。 */
  favoriteCount?: number
  /** 收藏的论坛帖子数。 */
  favoriteTopicCount?: number
  /** 收藏的商品数。 */
  favoriteProductCount?: number
  /** 创作者商城店铺摘要（仅当商城开启且拥有活跃店铺时返回）。 */
  storefront?: UserProfileStorefront | null
}

/**
 * 三种收藏的总数：作品 + 帖子 + 商品。
 *
 * 定义在这里而不是各页面自己相加——「收藏总数包含哪几种」是业务口径，
 * 散在多处就会出现某个页面漏算一种的情况。
 */
export function totalFavoriteCount(profile: UserProfileVO | null): number {
  if (!profile) return 0
  return (profile.favoriteCount ?? 0)
    + (profile.favoriteTopicCount ?? 0)
    + (profile.favoriteProductCount ?? 0)
}

/** Raw API shape. IDs and image URLs are normalized before crossing the service boundary. */
export type UserProfileApiDTO = Omit<UserProfileVO, 'id' | 'avatar' | 'banner' | 'decorations' | 'theme' | 'storefront'> & {
  id: ApiId
  avatar: string | null | undefined
  banner: string | null | undefined
  decorations?: AppearanceApiView | null
  theme?: ActiveThemeApiView | null
  storefront?: UserProfileStorefrontApiDTO | null
}

function mapUserProfileStorefront(value: UserProfileStorefrontApiDTO | null | undefined): UserProfileStorefront | null {
  if (!value || value.merchantId === null || value.merchantId === undefined) return null
  if (typeof value.merchantId === 'string' && !value.merchantId.trim()) return null
  const merchantId = normalizeId(value.merchantId, 'merchant id')
  const shopName = typeof value.shopName === 'string' ? value.shopName.trim() : ''
  const rawCount = Number(value.activeProductCount ?? 0)
  const activeProductCount = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0
  return {
    merchantId,
    shopName,
    activeProductCount
  }
}

export function mapUserProfile(value: UserProfileApiDTO): UserProfileVO {
  return {
    ...value,
    id: normalizeId(value.id, 'user id'),
    avatar: safeImageUrl(value.avatar),
    banner: safeImageUrl(value.banner),
    decorations: value.decorations ? mapAppearance(value.decorations) : null,
    theme: mapActiveTheme(value.theme),
    storefront: mapUserProfileStorefront(value.storefront)
  }
}

export interface UserUpdatePayload {
  username?: string
  nickname?: string
  avatar?: string
  banner?: string
  bio?: string
  qqId?: string
  birthday?: string | null
  gender?: string
  race?: string
  privacy?: string
  location?: string
}

export interface ProfileServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  /** 不传则匿名访问；公开 /api/v1/users/{id} 也建议带上（后端用以填充 followed 字段） */
  token?: string
}

export async function fetchCurrentUserProfile(
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<UserProfileApiDTO>('/api/v1/me/profile', buildOptions({ apiBase: options.apiBase, token: options.token })),
    'api.user.fetchCurrentUserProfile'
  ).then(mapUserProfile)
}

export async function fetchUserProfile(
  id: ApiId,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<UserProfileApiDTO>(`/api/v1/users/${encodeURIComponent(normalizeId(id, 'user id'))}`, buildOptions({ apiBase: options.apiBase, token: options.token, signal: options.signal })),
    'api.user.fetchUserProfile'
  ).then(mapUserProfile)
}

export async function updateUserProfile(
  payload: UserUpdatePayload,
  options: ProfileServiceOptions = {}
): Promise<UserProfileVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<UserProfileApiDTO>(
      '/api/v1/me/profile',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'PATCH', body: payload })
    ),
    'api.user.updateUserProfile'
  ).then(mapUserProfile)
}

/** Password changes have a separate limit and invalidate the account's existing sessions. */
export function changeAccountPassword(oldPassword: string, newPassword: string, options: { apiBase?: string; fetcher?: Fetcher } = {}): Promise<void> {
  return requestNoContent(
    '/api/v1/me/password',
    { ...options, method: 'PUT', body: { oldPassword, newPassword } },
    'account.security.errors.changeFailed'
  )
}
