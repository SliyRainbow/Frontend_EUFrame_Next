import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ContentTagRef } from '../../content/model/content-tag'

/**
 * 后台维护兴趣引导的选项（编辑及以上）：新用户第一次进首页时从里面挑几个感兴趣的。
 * 运营级小数据，整份读写，列表顺序就是展示顺序。
 *
 *   GET /api/admin/recommendation/interest-options              -> [{ tagId, name }]
 *   PUT /api/admin/recommendation/interest-options { tagIds }   -> 同上（存规范标签，同义词自动换掉、去重）
 */
const PATH = '/api/admin/recommendation/interest-options'

/** 与服务端 ManageInterestOptionsUseCase.MAX_OPTIONS 一致。 */
export const MAX_INTEREST_OPTIONS = 60

export interface InterestOptionAdminRequestOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
}

function mapOptions(options: Array<{ tagId: ApiId, name: string }> | null | undefined): ContentTagRef[] {
  return (options ?? []).map(option => ({ id: normalizeId(option.tagId, 'tag id'), name: option.name }))
}

export async function fetchInterestOptions(options: InterestOptionAdminRequestOptions = {}): Promise<ContentTagRef[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapOptions(await unwrap(
    () => fetcher<Array<{ tagId: ApiId, name: string }>>(PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchInterestOptions'
  ))
}

export async function saveInterestOptions(
  tagIds: readonly ApiId[],
  options: InterestOptionAdminRequestOptions = {}
): Promise<ContentTagRef[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapOptions(await unwrap(
    () => fetcher<Array<{ tagId: ApiId, name: string }>>(PATH, buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      method: 'PUT',
      body: { tagIds: tagIds.map(id => normalizeId(id, 'tag id')) }
    })),
    'api.admin.saveInterestOptions'
  ))
}
