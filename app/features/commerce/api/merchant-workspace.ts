import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { MerchantWorkspace, ShopProfileInput } from '../model/merchant-workspace'

/**
 * 商户工作台的身份接口。
 *
 * <p>商户平台的路由守卫、页头与停用判断都从这里取数，是整个 `/merchant/**` 的入口。</p>
 */
export interface MerchantWorkspaceRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/v1/commerce/merchant/shop'

/**
 * 线上 id 可能是 JSON number，进模型前统一字符串化（与店面接口同一处理）。
 *
 * <p>`canFulfilOrders` 是后来加的字段，按「可能没有」处理：前后端不是原子上线的，
 * 新前端打到旧后端时退回 `active`——旧后端正是按它拒绝发货的，行为与升级前一致。</p>
 */
type MerchantWorkspaceWire = Omit<MerchantWorkspace, 'merchantId' | 'canFulfilOrders' | 'requireProductReview'> & {
  merchantId: ApiId
  canFulfilOrders?: boolean | null
  requireProductReview?: boolean | null
}

function mapWorkspace(wire: MerchantWorkspaceWire): MerchantWorkspace {
  return {
    ...wire,
    merchantId: normalizeId(wire.merchantId, 'merchant id'),
    canFulfilOrders: wire.canFulfilOrders ?? wire.active,
    requireProductReview: wire.requireProductReview === true
  }
}

/**
 * 取我的店铺。
 *
 * <p>不是商户时后端返回 `data: null` 而不是 403——「还不是商户」是正常状态，
 * 前端据此把人导去入驻页而不是报错（与入驻接口的 `/mine` 同一约定）。</p>
 */
export async function fetchMyShop(
  options: MerchantWorkspaceRequestOptions = {}
): Promise<MerchantWorkspace | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const workspace = await unwrap(
    () => fetcher<MerchantWorkspaceWire | null>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyShop'
  )
  return workspace ? mapWorkspace(workspace) : null
}

/** 改店铺资料。店铺被平台停用时后端拒绝（403），由全局错误钩子提示。 */
export async function updateShopProfile(
  input: ShopProfileInput,
  options: MerchantWorkspaceRequestOptions = {}
): Promise<MerchantWorkspace> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapWorkspace(await unwrap(
    () => fetcher<MerchantWorkspaceWire>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.updateShopProfile'
  ))
}
