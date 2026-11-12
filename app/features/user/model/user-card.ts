/** 搜索、关注和粉丝列表共用的用户卡片展示字段。 */
export interface UserCardData {
  id: string
  nickname?: string | null
  username?: string | null
  avatar?: string | null
  bio?: string | null
  level?: number | null
}
