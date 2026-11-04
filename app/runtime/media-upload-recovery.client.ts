import type { MediaUploadRecoveryRecord } from '../features/content/model/media-upload'
import { parseMediaUploadRecovery } from '../features/content/model/media-upload-recovery'

const STORAGE_PREFIX = 'euframe:media-upload:v1:'

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function storageKey(sessionId: string): string {
  return `${STORAGE_PREFIX}${sessionId}`
}

export function savePendingMediaUpload(
  record: MediaUploadRecoveryRecord,
  storage: Storage | null = browserStorage()
): void {
  if (!storage) return
  try {
    storage.setItem(storageKey(record.sessionId), JSON.stringify(record))
  } catch {
    // Storage can be unavailable in private mode. Uploading still works without recovery.
  }
}

export function removePendingMediaUpload(
  sessionId: string,
  storage: Storage | null = browserStorage()
): void {
  if (!storage) return
  try {
    storage.removeItem(storageKey(sessionId))
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function findPendingMediaUploads(
  storage: Storage | null = browserStorage(),
  now = Date.now()
): MediaUploadRecoveryRecord[] {
  if (!storage) return []
  const records: MediaUploadRecoveryRecord[] = []
  try {
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      const key = storage.key(index)
      if (!key?.startsWith(STORAGE_PREFIX)) continue
      let record: MediaUploadRecoveryRecord | null = null
      try {
        const raw = storage.getItem(key)
        record = raw ? parseMediaUploadRecovery(JSON.parse(raw)) : null
      } catch {
        record = null
      }
      const expiry = record ? Date.parse(record.expiresAt) : Number.NaN
      if (!record || !Number.isFinite(expiry) || expiry <= now) {
        storage.removeItem(key)
        continue
      }
      records.push(record)
    }
  } catch {
    return []
  }
  return records.sort((left, right) => Date.parse(left.expiresAt) - Date.parse(right.expiresAt))
}
