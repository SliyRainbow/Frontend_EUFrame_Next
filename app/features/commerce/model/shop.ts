/** 店铺公开资料，不包含店主联系方式与平台审核字段。 */
export interface StorefrontShop {
  id: string
  displayName: string
  summary: string | null
  avatarUrl: string | null
}

/** 客服接待账号与经服务端校验的商品上下文。 */
export interface ShopContact {
  shop: StorefrontShop
  userId: string
  displayName: string
  avatarUrl: string | null
  product: { id: string; title: string; coverUrl: string | null } | null
}
