import type { MediaUploadRecoveryRecord, UploadedPart } from './media-upload'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

/** Browser storage is untrusted. Project allowed fields instead of asserting an entire object. */
export function parseMediaUploadRecovery(value: unknown): MediaUploadRecoveryRecord | null {
  if (!record(value) || !record(value.fingerprint) || !record(value.layout)) return null
  const { fingerprint, layout, strategy } = value
  if (strategy !== 'DIRECT_MULTIPART' && strategy !== 'PROXY_MULTIPART' && strategy !== 'MANAGED_MULTIPART') return null
  if (typeof value.sessionId !== 'string' || value.sessionId.length > 128
    || typeof value.expiresAt !== 'string' || !Number.isFinite(Date.parse(value.expiresAt))
    || typeof fingerprint.name !== 'string' || !positiveInteger(fingerprint.size)
    || typeof fingerprint.lastModified !== 'number' || !Number.isSafeInteger(fingerprint.lastModified)
    || typeof layout.uploadMethod !== 'string' || !positiveInteger(layout.partSize)
    || !positiveInteger(layout.totalParts) || layout.totalParts > 10_000
    || !positiveInteger(layout.maxConcurrency) || layout.maxConcurrency > 100
    || layout.expectedSize !== fingerprint.size
    || Math.ceil(fingerprint.size / layout.partSize) !== layout.totalParts) return null
  return {
    sessionId: value.sessionId,
    expiresAt: value.expiresAt,
    strategy,
    fingerprint: { name: fingerprint.name, size: fingerprint.size, lastModified: fingerprint.lastModified },
    layout: { uploadMethod: layout.uploadMethod, partSize: layout.partSize, totalParts: layout.totalParts,
      maxConcurrency: layout.maxConcurrency, expectedSize: fingerprint.size }
  }
}

export function parseUploadedMediaPart(value: unknown): UploadedPart | null {
  if (!record(value) || !positiveInteger(value.partNumber) || !positiveInteger(value.byteSize)) return null
  return { partNumber: value.partNumber, byteSize: value.byteSize,
    ...(typeof value.etag === 'string' ? { etag: value.etag } : {}),
    ...(typeof value.uploadedAt === 'string' ? { uploadedAt: value.uploadedAt } : {}) }
}
