import {
  buildOptions,
  getDefaultFetcher,
  unwrap,
  type ApiResult,
  type Fetcher
} from '../../../services/http'
import type {
  MediaAssetAccess,
  MediaAssetCatalogPage,
  MediaAssetKind,
  MediaAssetStatus,
  MediaAssetSummary
} from '../model/media-asset'

export interface ContentMediaAssetApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface ListMediaAssetsInput {
  kind: MediaAssetKind
  status?: MediaAssetStatus
  cursor?: string
  size?: number
}

function requestOptions(
  input: ContentMediaAssetApiOptions,
  query?: Record<string, string | number | undefined>
) {
  return buildOptions({
    apiBase: input.apiBase,
    signal: input.signal,
    query
  })
}

function requestFetcher(input: ContentMediaAssetApiOptions): Fetcher {
  return input.fetcher ?? getDefaultFetcher()
}

function normalizeSummary(asset: MediaAssetSummary): MediaAssetSummary {
  return { ...asset, id: String(asset.id) }
}

export async function listMediaAssets(
  input: ListMediaAssetsInput,
  request: ContentMediaAssetApiOptions = {}
): Promise<MediaAssetCatalogPage> {
  const page = await unwrap(requestFetcher(request)<MediaAssetCatalogPage>(
    '/api/content/media-assets',
    requestOptions(request, {
      kind: input.kind,
      status: input.status ?? 'READY',
      cursor: input.cursor,
      size: input.size ?? 30
    })
  ), '获取媒体资源失败')

  return {
    items: page.items.map(normalizeSummary),
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {})
  }
}

export async function lookupMediaAssets(
  ids: readonly string[],
  request: ContentMediaAssetApiOptions = {}
): Promise<MediaAssetSummary[]> {
  const uniqueIds = [...new Set(ids.filter(Boolean))]
  if (!uniqueIds.length) return []

  const assets = await unwrap(requestFetcher(request)<MediaAssetSummary[]>(
    '/api/content/media-assets/lookup',
    requestOptions(request, { ids: uniqueIds.join(',') })
  ), '恢复媒体资源失败')
  return assets.map(normalizeSummary)
}

function isApiResult<T>(value: unknown): value is ApiResult<T> {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'data' in value)
}

export async function getMediaAssetAccess(
  assetId: string,
  request: ContentMediaAssetApiOptions = {}
): Promise<MediaAssetAccess> {
  const response = await requestFetcher(request)<MediaAssetAccess>(
    `/api/content/media-assets/${encodeURIComponent(assetId)}/access-url`,
    requestOptions(request, { disposition: 'inline' })
  )

  // The existing endpoint returns its payload directly; also accept Result if standardized later.
  return isApiResult<MediaAssetAccess>(response)
    ? unwrap(Promise.resolve(response), '获取媒体预览失败')
    : response as unknown as MediaAssetAccess
}
