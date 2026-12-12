import { extractMediaAssetId } from '../../../utils/mediaAssetUrl'
import { mediaRequestCredentials } from '../../../utils/mediaFile'
import { getMediaAssetAccess, type ContentMediaAssetApiOptions } from './assets'
import type { MediaAssetAccess } from '../model/asset'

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
