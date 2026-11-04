import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { normalizeAmount } from '../../../utils/amount'
import type { CatalogDraft } from '../model/catalog-form'
import type { DecorationItem, DecorationKind } from '../model/decoration'
import { mapDecorationItem, type DecorationItemApiView, type DecorationRequestOptions } from './decoration'

/**
 * 后台管理系统商城的装扮目录（仅管理员）：上架什么、长什么样、卖多少、能用多久。
 *
 * <p>种类建好就不能改；有人买过的只能下架、不能删（后端 409）。</p>
 */
export interface CatalogItem extends DecorationItem {
  listed: boolean
  sortOrder: number
  /** 拥有它的人数（含已到期的）：大于 0 时只能下架 */
  ownerCount: number
}

export interface CatalogPage {
  content: CatalogItem[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

interface CatalogItemApiView extends DecorationItemApiView {
  listed: boolean
  sortOrder: number
  ownerCount: number
}

const BASE_PATH = '/api/admin/decorations'

function mapCatalogItem(view: CatalogItemApiView): CatalogItem {
  return { ...mapDecorationItem(view), listed: view.listed, sortOrder: view.sortOrder, ownerCount: view.ownerCount }
}

/** 草稿发给后端前的形状：金额保持字符串（后端按 BigDecimal 收），空串当没填。 */
function draftBody(draft: CatalogDraft) {
  return { ...draft, priceAmount: normalizeAmount(draft.priceAmount) }
}

export async function fetchCatalog(
  params: { kind: DecorationKind | null; page: number; size: number },
  options: DecorationRequestOptions = {}
): Promise<CatalogPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<Omit<CatalogPage, 'content'> & { content: CatalogItemApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { ...(params.kind ? { kind: params.kind } : {}), page: params.page, size: params.size }
    })),
    'api.decoration.fetchCatalog'
  )
  return { ...result, content: result.content.map(mapCatalogItem) }
}

export async function createCatalogItem(
  kind: DecorationKind,
  draft: CatalogDraft,
  options: DecorationRequestOptions = {}
): Promise<CatalogItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const created = await unwrap(
    () => fetcher<CatalogItemApiView>(BASE_PATH, buildOptions({
      apiBase: options.apiBase, method: 'POST', body: { kind, item: draftBody(draft) }, signal: options.signal
    })),
    'api.decoration.createCatalogItem'
  )
  return mapCatalogItem(created)
}

/** 改名称、外观、价格、时长、上下架。已经卖出的不受影响。 */
export async function updateCatalogItem(
  itemId: string,
  draft: CatalogDraft,
  options: DecorationRequestOptions = {}
): Promise<CatalogItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updated = await unwrap(
    () => fetcher<CatalogItemApiView>(`${BASE_PATH}/${encodeURIComponent(itemId)}`, buildOptions({
      apiBase: options.apiBase, method: 'PUT', body: draftBody(draft), signal: options.signal
    })),
    'api.decoration.updateCatalogItem'
  )
  return mapCatalogItem(updated)
}

/** 只能删没上架、也没人买过的。 */
export async function deleteCatalogItem(itemId: string, options: DecorationRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(`${BASE_PATH}/${encodeURIComponent(itemId)}`, buildOptions({
      apiBase: options.apiBase, method: 'DELETE', signal: options.signal
    })),
    'api.decoration.deleteCatalogItem'
  )
}
