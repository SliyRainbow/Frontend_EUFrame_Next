import { extractMediaAssetId } from '../../../utils/media-asset-url'
import { mediaRequestCredentials } from '../../../utils/media-file'
import { getMediaAssetAccess, type ContentMediaAssetApiOptions } from './content-media-assets'
import type { MediaAssetAccess } from '../model/media-asset'

export interface MediaReadRequest {
  url: string
  method: 'GET'
  headers: Record<string, string>
  credentials: 'include' | 'omit'
  expiresAt?: string
}

export interface MediaReadOptions extends ContentMediaAssetApiOptions {
  locationHref?: string
}

/** Resolves site assets before CORS fetches, so storage and gateway credentials follow the issued grant. */
export async function resolveMediaReadRequest(url: string, options: MediaReadOptions = {}): Promise<MediaReadRequest> {
  const page = options.locationHref ?? (typeof location !== 'undefined' ? location.href : 'https://localhost/')
  const target = new URL(url, page)
  const assetId = target.origin === new URL(page).origin ? extractMediaAssetId(target.pathname) : null
  if (assetId) {
    const grant: MediaAssetAccess = await getMediaAssetAccess(assetId, options)
    return grant
  }
  return { url, method: 'GET', headers: {}, credentials: mediaRequestCredentials(url, page) === 'include' ? 'include' : 'omit' }
}
