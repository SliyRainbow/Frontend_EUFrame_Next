import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'

export type StorageFieldType = 'TEXT' | 'URL' | 'NUMBER' | 'BOOLEAN' | 'PASSWORD' | 'PATH'

export interface StorageAdapterField {
  key: string
  label: string
  type: StorageFieldType
  required: boolean
  secret: boolean
  locationBinding: boolean
  defaultValue: string
  help: string
}

export interface StorageAdapterDescriptor {
  providerKind: string
  displayName: string
  description: string
  fields: StorageAdapterField[]
  deliveryModes: string[]
}

export interface StorageLocation {
  locationCode: string
  displayName: string
  providerKind: string
  enabled: boolean
  defaultUpload: boolean
  deliveryMode: string
  deliveryBaseUrl: string
  settings: Record<string, string>
  configuredSecretKeys: string[]
  referenced: boolean
  updatedAt: string
}

export interface SaveStorageLocation {
  locationCode: string
  displayName: string
  providerKind: string
  enabled: boolean
  defaultUpload: boolean
  deliveryMode: string
  deliveryBaseUrl: string
  settings: Record<string, string>
  secrets: Record<string, string>
}

export async function fetchStorageAdapters(options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return (await unwrap(fetcher<StorageAdapterDescriptor[] | null>(
    '/api/admin/system/storage/adapters', buildOptions({ apiBase: options.apiBase })
  ), '存储适配器加载失败')) ?? []
}

export async function fetchStorageLocations(options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return (await unwrap(fetcher<StorageLocation[] | null>(
    '/api/admin/system/storage/locations', buildOptions({ apiBase: options.apiBase })
  ), '存储位置加载失败')) ?? []
}

export async function saveStorageLocation(payload: SaveStorageLocation, options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<StorageLocation>(
    '/api/admin/system/storage/locations',
    buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
  ), '存储位置保存失败')
}

export async function testStorageLocation(code: string, options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(fetcher<void>(
    `/api/admin/system/storage/locations/${encodeURIComponent(code)}/test`,
    buildOptions({ apiBase: options.apiBase, method: 'POST' })
  ), '存储连接测试失败')
}
