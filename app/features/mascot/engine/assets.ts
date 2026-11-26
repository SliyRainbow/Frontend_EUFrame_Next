/**
 * 看板娘模型资产加载器：执行路径边界校验、SHA-256 完整性核验与贴图位图解码。
 */
import type { LoadedMascotAssets, MascotAssetEntry, MascotManifest, MascotQuality } from './types'

const MAX_ASSET_BYTES = 16 * 1024 * 1024

export function resolveMascotAssetUrl(file: string, manifestUrl: string): string {
  if (!file || file.startsWith('/') || file.includes('\\') || /(^|\/)\.\.(\/|$)/.test(file)) {
    throw new Error('Invalid mascot model asset path')
  }
  const url = new URL(file, manifestUrl)
  const parent = new URL('.', manifestUrl)
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== parent.origin || !url.pathname.startsWith(parent.pathname)) {
    throw new Error('Mascot model asset must remain inside its directory')
  }
  return url.href
}

function isValidAssetEntry(value: unknown): value is MascotAssetEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<MascotAssetEntry>
  return (
    typeof entry.path === 'string'
    && /^[a-f0-9]{64}$/.test(entry.sha256 ?? '')
    && typeof entry.bytes === 'number'
    && Number.isInteger(entry.bytes)
    && entry.bytes > 0
    && entry.bytes <= MAX_ASSET_BYTES
  )
}

export function validateMascotManifest(raw: unknown): MascotManifest {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid mascot manifest')
  const manifest = raw as Partial<MascotManifest>
  if (
    manifest.schema !== 1
    || manifest.runtime !== 'cubism-core'
    || !manifest.files
    || !Array.isArray(manifest.bounds)
    || manifest.bounds.length !== 4
    || !manifest.bounds.every(Number.isFinite)
    || manifest.bounds[2]! <= manifest.bounds[0]!
    || manifest.bounds[3]! <= manifest.bounds[1]!
  ) {
    throw new Error('Unsupported mascot manifest structure')
  }
  if (!Array.isArray(manifest.files.textures) || manifest.files.textures.length !== 3) {
    throw new Error('Mascot manifest requires three high-resolution texture atlases')
  }
  if (!Array.isArray(manifest.files.texturesLow) || manifest.files.texturesLow.length !== 3) {
    throw new Error('Mascot manifest requires three low-resolution texture atlases')
  }
  const requiredEntries = [
    manifest.files.moc,
    manifest.files.motion,
    manifest.files.physics,
    ...manifest.files.textures,
    ...manifest.files.texturesLow
  ]
  if (!requiredEntries.every(isValidAssetEntry)) {
    throw new Error('Invalid mascot asset integrity descriptor')
  }
  return manifest as MascotManifest
}

async function fetchVerifiedBytes(url: string, signal: AbortSignal, expected?: MascotAssetEntry): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal, credentials: 'same-origin', cache: 'default' })
  if (!response.ok) {
    throw new Error(`Mascot asset HTTP ${response.status}`)
  }
  if (Number(response.headers.get('content-length')) > MAX_ASSET_BYTES) {
    throw new Error('Mascot asset exceeds size limit')
  }
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength > MAX_ASSET_BYTES) {
    throw new Error('Mascot asset exceeds size limit')
  }
  if (expected) {
    if (bytes.byteLength !== expected.bytes) {
      throw new Error('Mascot asset byte length mismatch')
    }
    if (globalThis.crypto?.subtle) {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
      const hash = [...new Uint8Array(digest)].map(item => item.toString(16).padStart(2, '0')).join('')
      if (hash !== expected.sha256) {
        throw new Error('Mascot asset SHA-256 integrity mismatch')
      }
    }
  }
  signal.throwIfAborted()
  return bytes
}

async function decodeTextureImage(bytes: ArrayBuffer, signal: AbortSignal): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([bytes], { type: 'image/png' })
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none' })
    if (signal.aborted) {
      bitmap.close()
      signal.throwIfAborted()
    }
    return bitmap
  }
  const objectUrl = URL.createObjectURL(blob)
  const image = new Image()
  try {
    image.src = objectUrl
    await image.decode()
    signal.throwIfAborted()
    return image
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function loadMascotAssets(
  manifestUrl: string,
  options: { signal: AbortSignal; quality: MascotQuality }
): Promise<LoadedMascotAssets> {
  const manifestBytes = await fetchVerifiedBytes(manifestUrl, options.signal)
  const manifest = validateMascotManifest(JSON.parse(new TextDecoder().decode(manifestBytes)))
  const texturesSpec = options.quality === 'low' ? manifest.files.texturesLow : manifest.files.textures
  const decodedImages: (ImageBitmap | HTMLImageElement)[] = []

  const [mocResult, motionResult, physicsResult, ...textureResults] = await Promise.allSettled([
    fetchVerifiedBytes(resolveMascotAssetUrl(manifest.files.moc.path, manifestUrl), options.signal, manifest.files.moc),
    fetchVerifiedBytes(resolveMascotAssetUrl(manifest.files.motion.path, manifestUrl), options.signal, manifest.files.motion)
      .then(bytes => JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>),
    fetchVerifiedBytes(resolveMascotAssetUrl(manifest.files.physics.path, manifestUrl), options.signal, manifest.files.physics)
      .then(bytes => JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>),
    ...texturesSpec.map(async (spec) => {
      const bytes = await fetchVerifiedBytes(resolveMascotAssetUrl(spec.path, manifestUrl), options.signal, spec)
      const decoded = await decodeTextureImage(bytes, options.signal)
      decodedImages.push(decoded)
      return decoded
    })
  ])

  const allSettled = [mocResult, motionResult, physicsResult, ...textureResults]
  const rejected = allSettled.find(item => item.status === 'rejected')
  if (rejected || options.signal.aborted) {
    for (const img of decodedImages) {
      if ('close' in img && typeof img.close === 'function') img.close()
    }
    if (rejected && rejected.status === 'rejected') throw rejected.reason
    options.signal.throwIfAborted()
  }

  return {
    manifest,
    moc: (mocResult as PromiseFulfilledResult<ArrayBuffer>).value,
    motion: (motionResult as PromiseFulfilledResult<Record<string, unknown>>).value,
    physics: (physicsResult as PromiseFulfilledResult<Record<string, unknown>>).value,
    images: textureResults.map(item => (item as PromiseFulfilledResult<ImageBitmap | HTMLImageElement>).value),
    release() {
      for (const img of decodedImages) {
        if ('close' in img && typeof img.close === 'function') img.close()
      }
      decodedImages.length = 0
    }
  }
}
