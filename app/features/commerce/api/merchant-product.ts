import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { mapProduct, type ProductWire } from './product-wire'
import type { Product, ProductAttribute, ProductStatus } from '../model/product'

export interface MerchantProductRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface ProductPage {
  content: Product[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

const BASE_PATH = '/api/commerce/merchant/products'

/**
 * 商户后台的"我的商品"。
 *
 * <p>接口刻意没有 merchantId 入参——归属由登录者的商户身份决定。
 * 让前端传商户 id 就等于把归属交给调用方声明。</p>
 *
 * <p>所有响应都过 {@link mapProduct}：线上 id 可能是 JSON number、
 * BigDecimal 金额可能是 number，归一规则集中在 product-wire.ts。</p>
 */
export async function fetchMyProducts(
  params: { status?: ProductStatus; page: number; size: number },
  options: MerchantProductRequestOptions = {}
): Promise<ProductPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<ProductPage, 'content'> & { content: ProductWire[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status, page: params.page, size: params.size }
    })),
    'api.commerce.fetchMyProducts'
  )
  return { ...page, content: page.content.map(mapProduct) }
}

export async function fetchMyProduct(
  productId: string,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyProduct'
  )
  return mapProduct(wire)
}

/**
 * 商品编辑的提交载荷。
 *
 * <p>分类、图册与参数是**整体替换**语义：后端拿到什么就存什么，不传等于清空。
 * 所以编辑已有商品时，调用方必须把当前的分类/图册/参数原样带上——
 * 只改标题就漏传这几项，会把商品的分类、图和参数一并抹掉（分类曾经就因为表单从不提交而每次编辑都被清空）。
 * 这三个字段因此刻意不是可选的，让漏传在类型检查阶段就暴露。</p>
 */
export interface ProductListingInput {
  title: string
  subtitle?: string | null
  description?: string | null
  coverUrl?: string | null
  /** null 即「不分类」；只能是启用中的分类（后端校验）。 */
  categoryId: string | null
  imageUrls: string[]
  attributes: ProductAttribute[]
}

export interface WorkspaceSkuInput {
  skuId?: string | null
  skuCode?: string | null
  displayName: string
  imageUrl?: string | null
  priceAmount?: string | null
  pricePoints?: number | null
  originalAmount?: string | null
  stockQuantity?: number | null
  active: boolean
}

export interface ProductWorkspaceInput extends ProductListingInput {
  skus: WorkspaceSkuInput[]
  submit: boolean
}

export async function createProduct(
  input: ProductListingInput,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.createProduct'
  )
  return mapProduct(wire)
}

export async function updateProduct(
  productId: string,
  input: ProductListingInput,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.updateProduct'
  )
  return mapProduct(wire)
}

export async function createProductWorkspace(
  input: ProductWorkspaceInput,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/workspace`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.createProductWorkspace'
  )
  return mapProduct(wire)
}

export async function updateProductWorkspace(
  productId: string,
  input: ProductWorkspaceInput,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}/workspace`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.updateProductWorkspace'
  )
  return mapProduct(wire)
}

export async function deleteMyProduct(
  productId: string,
  options: MerchantProductRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.deleteMyProduct'
  )
}

/** 发起上架。落到待审还是直接在售，由站点的上架审核开关决定，前端不预判。 */
export async function submitProductForListing(
  productId: string,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}/submit`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.submitProductForListing'
  )
  return mapProduct(wire)
}

export async function delistProduct(
  productId: string,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}/delist`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.delistProduct'
  )
  return mapProduct(wire)
}

/** 规格表单。`skuId` 为空即新增。 */
export interface SkuInput {
  skuId?: string | null
  skuCode?: string | null
  displayName: string
  /** 规格图；可空，买家选规格时展示。 */
  imageUrl?: string | null
  priceAmount?: string | null
  pricePoints?: number | null
  originalAmount?: string | null
  stockQuantity?: number | null
  position: number
}

export async function saveProductSku(
  productId: string,
  input: SkuInput,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(`${BASE_PATH}/${encodeURIComponent(productId)}/skus`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.saveProductSku'
  )
  return mapProduct(wire)
}

export async function changeProductSkuActive(
  productId: string,
  skuId: string,
  active: boolean,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(
      `${BASE_PATH}/${encodeURIComponent(productId)}/skus/${encodeURIComponent(skuId)}/active`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', query: { active }, signal: options.signal })),
    'api.commerce.changeProductSkuActive'
  )
  return mapProduct(wire)
}

export async function removeProductSku(
  productId: string,
  skuId: string,
  options: MerchantProductRequestOptions = {}
): Promise<Product> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ProductWire>(
      `${BASE_PATH}/${encodeURIComponent(productId)}/skus/${encodeURIComponent(skuId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.removeProductSku'
  )
  return mapProduct(wire)
}
