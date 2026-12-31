export type MediaUploadStrategy = 'DIRECT_MULTIPART' | 'PROXY_MULTIPART' | 'MANAGED_MULTIPART'

export type MediaUploadSessionStatus
  = | 'CREATED'
    | 'UPLOADING'
    | 'UPLOADED'
    | 'COMPLETING'
    | 'COMPLETED'
    | 'EXPIRED'
    | 'FAILED'
    | 'ABORTED'

export type MediaUploadTaskStatus
  = | 'idle'
    | 'initializing'
    | 'uploading'
    | 'paused'
    | 'completing'
    | 'completed'
    | 'canceling'
    | 'canceled'
    | 'failed'

/** 上传拿来做什么：作品素材，或公开展示 / 只给自己看的站内小图（按「站内小图」规则收） */
export type MediaUploadPurpose = 'WORK' | 'PUBLIC_IMAGE' | 'PRIVATE_IMAGE'

export interface CreateMediaUploadSessionInput {
  mediaKind: string
  originalFilename: string
  mimeType: string
  byteSize: number
  /** 不传就是作品素材 */
  purpose?: MediaUploadPurpose
}

export interface UploadSession {
  sessionId: string
  strategy: MediaUploadStrategy
  uploadMethod: string
  partSize: number
  totalParts: number
  maxConcurrency: number
  expiresAt: string
  expectedSize: number
  status: MediaUploadSessionStatus
  assetId?: string
  failureCode?: string
  failureReason?: string
  replayed: boolean
}

export interface UploadedPart {
  partNumber: number
  byteSize: number
  etag?: string
  uploadedAt?: string
}

export interface PartAuthorization {
  partNumber: number
  url: string
  method: string
  headers: Record<string, string>
  contentLength: number
  expiresAt: string
}

export interface CompletionResult {
  sessionId: string
  status: MediaUploadSessionStatus
  assetId?: string
  sha256?: string | null
  mimeType: string
  byteSize: number
}

export interface MediaFileFingerprint {
  name: string
  size: number
  lastModified: number
}

export interface MediaUploadLayout {
  uploadMethod: string
  partSize: number
  totalParts: number
  maxConcurrency: number
  expectedSize: number
}

/** Persisted recovery data deliberately excludes authorizations and provider URLs. */
export interface MediaUploadRecoveryRecord {
  sessionId: string
  fingerprint: MediaFileFingerprint
  strategy: MediaUploadStrategy
  layout: MediaUploadLayout
  expiresAt: string
}

export function fingerprintMediaFile(file: Pick<File, 'name' | 'size' | 'lastModified'>): MediaFileFingerprint {
  return {
    name: file.name,
    size: file.size,
    lastModified: file.lastModified
  }
}

export function mediaFileMatchesFingerprint(
  file: Pick<File, 'name' | 'size' | 'lastModified'>,
  fingerprint: MediaFileFingerprint
): boolean {
  return file.name === fingerprint.name
    && file.size === fingerprint.size
    && file.lastModified === fingerprint.lastModified
}

export function recoveryRecordFromSession(
  file: Pick<File, 'name' | 'size' | 'lastModified'>,
  session: UploadSession
): MediaUploadRecoveryRecord {
  return {
    sessionId: session.sessionId,
    fingerprint: fingerprintMediaFile(file),
    strategy: session.strategy,
    layout: {
      uploadMethod: session.uploadMethod,
      partSize: session.partSize,
      totalParts: session.totalParts,
      maxConcurrency: session.maxConcurrency,
      expectedSize: session.expectedSize
    },
    expiresAt: session.expiresAt
  }
}
