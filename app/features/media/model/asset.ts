export type MediaAssetKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'SUBTITLE' | 'LYRICS' | 'ARCHIVE' | 'DOCUMENT' | 'OTHER'

export type MediaAssetStatus = 'PENDING' | 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED' | 'QUARANTINED' | 'DELETED'

export interface MediaAssetSummary {
  id: string
  originalFilename: string
  kind: MediaAssetKind
  mimeType: string
  byteSize: number
  width: number | null
  height: number | null
  durationMs: number | null
  status: MediaAssetStatus
  createdAt: string
  previewable: boolean
  inUse?: boolean
}

export interface MediaAssetCatalogPage {
  items: MediaAssetSummary[]
  nextCursor?: string
}

/** Send only the headers in this grant to its URL; never forward the application's user token. */
export interface MediaAssetAccess {
  url: string
  expiresAt: string
  method: 'GET'
  headers: Record<string, string>
  credentials: 'include' | 'omit'
}

export type MediaAssetFieldKind = 'image' | 'video' | 'audio' | 'subtitle' | 'lyrics' | 'archive' | 'document'

export const MEDIA_ASSET_KIND_BY_FIELD: Record<MediaAssetFieldKind, MediaAssetKind> = {
  image: 'IMAGE',
  video: 'VIDEO',
  audio: 'AUDIO',
  subtitle: 'SUBTITLE',
  lyrics: 'LYRICS',
  archive: 'ARCHIVE',
  document: 'DOCUMENT'
}
