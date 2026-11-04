import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { mapAdminProduct, type AdminProductWire } from './product-wire'
import type { AdminProduct, ProductStatus } from '../model/product'

/**
 * 管理后台的商品处置接口。
 *
 * <p>这些端点<strong>与站点的上架审核开关无关</strong>：关掉审核之后商户提交的商品
 * 直接上架、不再经过 approve，但 suspend / 修改 / 删除照常可用。界面也不该因为
 * 开关关闭就把这些按钮藏起来。</p>
 *
 * <p>响应统一过 {@link mapAdminProduct}：线上 id 可能是 JSON number、
 * BigDecimal 金额可能是 number，归一规则集中在 product-wire.ts。</p>
 */
export interface AdminProductPage {
  content: AdminProduct[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AdminProductRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/admin/commerce/products'

export async function fetchAdminProducts(
  params: { status: ProductStatus; page: number; size: number },
  options: AdminProductRequestOptions = {}
): Promise<AdminProductPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminProductPage, 'content'> & { content: AdminProductWire[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status, page: params.page, size: params.size }
    })),
    'api.commerce.fetchAdminProducts'
  )
  return { ...page, content: page.content.map(mapAdminProduct) }
}

export async function approveProduct(
  productId: string,
  note: string,
  options: AdminProductRequestOptions = {}
): Promise<AdminProduct> {
  return post(productId, 'approve', { note }, options, 'api.commerce.approveProduct')
}

export async function rejectProduct(
  productId: string,
  reason: string,
  options: AdminProductRequestOptions = {}
): Promise<AdminProduct> {
  return post(productId, 'reject', { reason }, options, 'api.commerce.rejectProduct')
}

/** 强制下架。与商户自行下架不同，商户不能自行撤销。 */
export async function suspendProduct(
  productId: string,
  reason: string,
  options: AdminProductRequestOptions = {}
): Promise<AdminProduct> {
  return post(productId, 'suspend', { reason }, options, 'api.commerce.suspendProduct')
}

/** 解除强制下架，退回商户草稿，由商户重新提交。 */
export async function reinstateProduct(
  productId: string,
  note: string,
  options: AdminProductRequestOptions = {}
): Promise<AdminProduct> {
  return post(productId, 'reinstate', { note }, options, 'api.commerce.reinstateProduct')
}

export interface AdminEditProductInput {
  title: string
  subtitle?: string | null
  description?: string | null
  coverUrl?: string | null
  categoryId?: string | null
}

/** 管理员修改商品内容。权威操作：不改变状态、不触发重新审核。 */
export async function editProductAsAdmin(
  productId: string,
  input: AdminEditProductInput,
  options: AdminProductRequestOptions = {}
): Promise<AdminProduct> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<AdminProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.editProductAsAdmin'
  )
  return mapAdminProduct(wire)
}

export async function deleteProductAsAdmin(
  productId: string,
  options: AdminProductRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.deleteProductAsAdmin'
  )
}

/** 四个处置动作的形状一致（POST 到子路径 + 一个文本字段），抽出来免得写四遍。 */
async function post(
  productId: string,
  action: string,
  body: Record<string, string>,
  options: AdminProductRequestOptions,
  operation: string
): Promise<AdminProduct> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<AdminProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    operation
  )
  return mapAdminProduct(wire)
}
