import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentTagRef, type ApiContentTagRef } from '../../content/api/content-tag-wire'
import type { InterestOverview } from '../model/recommendation'

/**
 * 他自己选的兴趣与首页的兴趣引导。要求登录。
 *
 *   GET    /api/recommendations/interests               -> { options, declared, onboardingPending }
 *   PUT    /api/recommendations/interests  { tagIds }   整份改成这些，并记下引导已答过 -> 同上
 *   PUT    /api/recommendations/interests/onboarding    跳过引导（选的兴趣不变）
 *   DELETE /api/recommendations/interests/{tagId}       删掉一个选过的兴趣
 *
 * 服务端只收当前可选的与他本来就选着的，别的 id 忽略，最多 30 个；新选上的若之前屏蔽过，一并恢复。
 */
const BASE_PATH = '/api/recommendations/interests'

interface ApiInterestOverview {
  options: Array<{ tagId: ApiId, name: string, selected: boolean }> | null
  declared: ApiContentTagRef[] | null
  onboardingPending: boolean
}

export interface InterestRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function mapOverview(overview: ApiInterestOverview | null | undefined): InterestOverview {
  return {
    options: (overview?.options ?? []).map(option => ({
      id: normalizeId(option.tagId, 'tag id'),
      name: option.name,
      selected: option.selected === true
    })),
    declared: (overview?.declared ?? []).map(mapContentTagRef),
    onboardingPending: overview?.onboardingPending === true
  }
}

export async function fetchInterests(options: InterestRequestOptions = {}): Promise<InterestOverview> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapOverview(await unwrap(
    () => fetcher<ApiInterestOverview>(BASE_PATH, buildOptions({ apiBase: options.apiBase })),
    'api.recommendation.fetchInterests'
  ))
}

export async function saveInterests(tagIds: readonly ApiId[], options: InterestRequestOptions = {}): Promise<InterestOverview> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapOverview(await unwrap(
    () => fetcher<ApiInterestOverview>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: { tagIds: tagIds.map(id => normalizeId(id, 'tag id')) }
    })),
    'api.recommendation.saveInterests'
  ))
}

export async function skipInterestOnboarding(options: InterestRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(`${BASE_PATH}/onboarding`, buildOptions({ apiBase: options.apiBase, method: 'PUT' })),
    'api.recommendation.skipInterestOnboarding'
  )
}

export async function removeInterest(tagId: ApiId, options: InterestRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(`${BASE_PATH}/${encodeURIComponent(normalizeId(tagId, 'tag id'))}`, buildOptions({
      apiBase: options.apiBase, method: 'DELETE'
    })),
    'api.recommendation.removeInterest'
  )
}
