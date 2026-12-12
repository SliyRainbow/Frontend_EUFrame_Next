import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export type CollectionVisibility = 'PUBLIC' | 'PRIVATE'
export interface DefaultCollectionSettings { visibility: CollectionVisibility }
interface Options { apiBase?: string; signal?: AbortSignal; fetcher?: Fetcher }
const path = '/api/v1/collections/default/settings'

export function fetchDefaultCollectionSettings(options: Options = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<DefaultCollectionSettings>(path, buildOptions({ apiBase: options.apiBase, signal: options.signal })), 'account.privacy.loadFailed', { silent: true })
}

export function updateDefaultCollectionSettings(visibility: CollectionVisibility, options: Options = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<DefaultCollectionSettings>(path, buildOptions({
    apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: { visibility }
  })), 'account.privacy.saveFailed', { silent: true })
}
