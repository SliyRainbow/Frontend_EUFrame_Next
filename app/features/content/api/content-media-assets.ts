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
  kind?: MediaAssetKind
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
  const page = await unwrap(() => requestFetcher(request)<MediaAssetCatalogPage>(
    '/api/content/media-assets',
    requestOptions(request, {
      kind: input.kind,
      status: input.status ?? 'READY',
      cursor: input.cursor,
      size: input.size ?? 30
    })
  ), 'api.content.listMediaAssets')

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

  const assets = await unwrap(() => requestFetcher(request)<MediaAssetSummary[]>(
    '/api/content/media-assets/lookup',
    requestOptions(request, { ids: uniqueIds.join(',') })
  ), 'api.content.lookupMediaAssets')
  return assets.map(normalizeSummary)
}

export async function renameMediaAsset(assetId: string, filename: string, request: ContentMediaAssetApiOptions = {}): Promise<void> {
  await unwrap(() => requestFetcher(request)<void>(`/api/content/media-assets/${encodeURIComponent(assetId)}`,
    buildOptions({ apiBase: request.apiBase, signal: request.signal, method: 'PATCH', body: { filename } })
  ), 'creator.mediaLibrary.renameFailed')
}

export async function deleteMediaAsset(assetId: string, request: ContentMediaAssetApiOptions = {}): Promise<void> {
  await unwrap(() => requestFetcher(request)<void>(`/api/content/media-assets/${encodeURIComponent(assetId)}`,
    buildOptions({ apiBase: request.apiBase, signal: request.signal, method: 'DELETE' })
  ), 'creator.mediaLibrary.deleteFailed')
}

function isApiResult<T>(value: unknown): value is ApiResult<T> {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'data' in value)
}

export async function getMediaAssetAccess(
  assetId: string,
  request: ContentMediaAssetApiOptions = {}
): Promise<MediaAssetAccess> {
  return unwrap(async () => {
    const response: unknown = await requestFetcher(request)<MediaAssetAccess>(
      `/api/content/media-assets/${encodeURIComponent(assetId)}/access-url`,
      requestOptions(request)
    )
    // Adapt the existing bare response before unwrapping; retry must issue a new request.
    return isApiResult<MediaAssetAccess>(response) ? response : { code: 200, data: response as MediaAssetAccess }
  }, '获取媒体预览失败')
}
