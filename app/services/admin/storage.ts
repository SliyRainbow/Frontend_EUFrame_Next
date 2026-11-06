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
  /** 只能交付已有文件（如经媒体网关读取的 R2 桶），不能作默认上传位置 */
  readOnly?: boolean
}

/** 交付方式与它要在位置上填的设置（媒体网关的域名、密钥编号与密钥），换哪个适配器都是同一套 */
export interface StorageDeliveryMode {
  code: string
  fields: StorageAdapterField[]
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
  return (await unwrap(() => fetcher<StorageAdapterDescriptor[] | null>(
    '/api/admin/system/storage/adapters', buildOptions({ apiBase: options.apiBase, signal: options.signal })
  ), 'api.admin.fetchStorageAdapters')) ?? []
}

export async function fetchStorageDeliveryModes(options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return (await unwrap(() => fetcher<StorageDeliveryMode[] | null>(
    '/api/admin/system/storage/delivery-modes', buildOptions({ apiBase: options.apiBase, signal: options.signal })
  ), 'api.admin.fetchStorageDeliveryModes')) ?? []
}

export async function fetchStorageLocations(options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return (await unwrap(() => fetcher<StorageLocation[] | null>(
    '/api/admin/system/storage/locations', buildOptions({ apiBase: options.apiBase, signal: options.signal })
  ), 'api.admin.fetchStorageLocations')) ?? []
}

export async function saveStorageLocation(payload: SaveStorageLocation, options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<StorageLocation>(
    '/api/admin/system/storage/locations',
    buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
  ), 'api.admin.saveStorageLocation')
}

export async function testStorageLocation(code: string, options: AdminServiceOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(() => fetcher<void>(
    `/api/admin/system/storage/locations/${encodeURIComponent(code)}/test`,
    buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })
  ), 'api.admin.testStorageLocation')
}
