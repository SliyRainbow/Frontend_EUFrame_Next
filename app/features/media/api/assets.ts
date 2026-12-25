import {
  requestNoContent,
  buildOptions,
  getDefaultFetcher,
  unwrap,
  type Fetcher
} from '../../../services/http'
import type {
  MediaAssetAccess,
  MediaAssetCatalogPage,
  MediaAssetKind,
  MediaAssetStatus,
  MediaAssetSummary
} from '../model/asset'

export interface ContentMediaAssetApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  silent?: boolean
}

export interface ListMediaAssetsInput {
  kind?: MediaAssetKind
  status?: MediaAssetStatus
  keyword?: string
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
  const trimmedKeyword = input.keyword?.trim()
  const page = await unwrap(() => requestFetcher(request)<MediaAssetCatalogPage>(
    '/api/v1/media',
    requestOptions(request, {
      kind: input.kind,
      status: input.status ?? 'READY',
      ...(trimmedKeyword ? { keyword: trimmedKeyword } : {}),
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
    '/api/v1/media/lookup',
    requestOptions(request, { ids: uniqueIds.join(',') })
  ), 'api.content.lookupMediaAssets')
  return assets.map(normalizeSummary)
}

export async function renameMediaAsset(assetId: string, filename: string, request: ContentMediaAssetApiOptions = {}): Promise<void> {
  await requestNoContent(
    `/api/v1/media/${encodeURIComponent(assetId)}`,
    { ...request, method: 'PATCH', body: { filename } },
    'creator.mediaLibrary.renameFailed'
  )
}

export async function deleteMediaAsset(assetId: string, request: ContentMediaAssetApiOptions = {}): Promise<void> {
  await requestNoContent(
    `/api/v1/media/${encodeURIComponent(assetId)}`,
    { ...request, method: 'DELETE' },
    'creator.mediaLibrary.deleteFailed'
  )
}

export async function getMediaAssetAccess(assetId: string, request: ContentMediaAssetApiOptions = {}): Promise<MediaAssetAccess> {
  return unwrap(() => requestFetcher(request)<MediaAssetAccess>(
    `/api/v1/media/${encodeURIComponent(assetId)}/grants`,
    buildOptions({ apiBase: request.apiBase, signal: request.signal, method: 'POST', body: { purpose: 'PREVIEW' } })
  ), 'api.content.mediaAssetAccess', { silent: request.silent })
}
