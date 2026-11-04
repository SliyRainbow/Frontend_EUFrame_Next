import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { AdminProductCategory, CategoryFormInput } from '../model/category'

/**
 * 管理后台的商品分类接口。
 *
 * <p>列表含停用项（管理端要能看到全量），后端按 position asc, id asc 返回；
 * 树形的"顶层 → 子分类"顺序由展示层拍平，接口本身不表达层级。</p>
 */
export interface AdminCategoryRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/admin/commerce/categories'

/** 线上 id 是 JSON number（Long 可能超过 2^53），进模型前统一成字符串，与商品上的 categoryId 同一形态。 */
type AdminCategoryApiView = Omit<AdminProductCategory, 'id' | 'parentId'> & { id: ApiId, parentId: ApiId | null }

function mapCategory(view: AdminCategoryApiView): AdminProductCategory {
  return {
    ...view,
    id: normalizeId(view.id, 'category id'),
    parentId: view.parentId == null ? null : normalizeId(view.parentId, 'category parent id')
  }
}

export async function fetchAdminCategories(
  options: AdminCategoryRequestOptions = {}
): Promise<AdminProductCategory[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const categories = await unwrap(
    () => fetcher<AdminCategoryApiView[]>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchAdminCategories'
  )
  return categories.map(mapCategory)
}

export async function createCategory(
  input: CategoryFormInput,
  options: AdminCategoryRequestOptions = {}
): Promise<AdminProductCategory> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapCategory(await unwrap(
    () => fetcher<AdminCategoryApiView>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.createCategory'
  ))
}

export async function updateCategory(
  categoryId: string,
  input: CategoryFormInput,
  options: AdminCategoryRequestOptions = {}
): Promise<AdminProductCategory> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapCategory(await unwrap(
    () => fetcher<AdminCategoryApiView>(`${BASE_PATH}/${encodeURIComponent(categoryId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.updateCategory'
  ))
}

export async function activateCategory(
  categoryId: string,
  options: AdminCategoryRequestOptions = {}
): Promise<AdminProductCategory> {
  return changeActive(categoryId, 'activate', options)
}

/** 停用不删数据：已有商品关联保留，前台只是不再展示。 */
export async function deactivateCategory(
  categoryId: string,
  options: AdminCategoryRequestOptions = {}
): Promise<AdminProductCategory> {
  return changeActive(categoryId, 'deactivate', options)
}

export async function deleteCategory(
  categoryId: string,
  options: AdminCategoryRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(`${BASE_PATH}/${encodeURIComponent(categoryId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.deleteCategory'
  )
}

/** 启用/停用形状一致（POST 到子路径、无 body），抽出来免得写两遍；兜底 key 也因此共用。 */
async function changeActive(
  categoryId: string,
  action: 'activate' | 'deactivate',
  options: AdminCategoryRequestOptions
): Promise<AdminProductCategory> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapCategory(await unwrap(
    () => fetcher<AdminCategoryApiView>(`${BASE_PATH}/${encodeURIComponent(categoryId)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.changeCategoryActive'
  ))
}
