import { buildOptions, type FetchOptions } from '../../../services/http'
import type { RawOpenApiDocument } from '../model/openApiReference'

export type RawJsonFetcher = <T>(url: string, options?: FetchOptions) => Promise<T>

export interface OpenApiSpecRequestOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: RawJsonFetcher
}

function getDefaultRawFetcher(): RawJsonFetcher {
  const fetcher = (globalThis as { $fetch?: RawJsonFetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

/**
 * 读取服务端对外发布的标准 OpenAPI 3 契约文档。
 *
 * `/api/v1/openapi.json` 为标准 OpenAPI 协议直出文档（不包裹 `{"data": ...}` 业务信封），
 * 因此使用独立的 `RawJsonFetcher` 类型契约，与业务 `ApiData<T>` 通道清晰隔离。
 */
export async function fetchOpenApiSpecification(options: OpenApiSpecRequestOptions = {}): Promise<RawOpenApiDocument> {
  const fetcher = options.fetcher ?? getDefaultRawFetcher()
  return fetcher<RawOpenApiDocument>(
    '/api/v1/openapi.json',
    buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'GET' })
  )
}
