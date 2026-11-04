import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { RecommendationPrivacySetting } from '../model/recommendation'

/**
 * 推荐隐私开关。要求登录。
 *
 *   GET /api/recommendations/privacy-setting -> { historyEnabled, personalizedEnabled }
 *   PUT /api/recommendations/privacy-setting   两项都要给，整份替换
 */
const PATH = '/api/recommendations/privacy-setting'

export interface PrivacySettingRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function normalize(setting: Partial<RecommendationPrivacySetting> | null | undefined): RecommendationPrivacySetting {
  // 读不到时按服务端的默认值（都开）理解，而不是悄悄当成关掉
  return {
    historyEnabled: setting?.historyEnabled !== false,
    personalizedEnabled: setting?.personalizedEnabled !== false
  }
}

export async function fetchPrivacySetting(options: PrivacySettingRequestOptions = {}): Promise<RecommendationPrivacySetting> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return normalize(await unwrap(
    () => fetcher<RecommendationPrivacySetting>(PATH, buildOptions({ apiBase: options.apiBase })),
    'api.recommendation.fetchPrivacySetting'
  ))
}

export async function updatePrivacySetting(
  setting: RecommendationPrivacySetting,
  options: PrivacySettingRequestOptions = {}
): Promise<RecommendationPrivacySetting> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return normalize(await unwrap(
    () => fetcher<RecommendationPrivacySetting>(PATH, buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: { historyEnabled: setting.historyEnabled, personalizedEnabled: setting.personalizedEnabled }
    })),
    'api.recommendation.updatePrivacySetting'
  ))
}
