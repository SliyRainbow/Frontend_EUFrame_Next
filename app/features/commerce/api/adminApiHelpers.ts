import {
  buildOptions,
  getDefaultFetcher,
  unwrap,
  type ApiRequestOptions
} from '../../../services/http'

/**
 * 管理端电商接口共享分页响应与传输助手。
 */
export interface AdminCommercePage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export async function fetchAdminCommercePage<TView, TModel>(
  basePath: string,
  query: Record<string, string | number | boolean | undefined>,
  mapper: (view: TView) => TModel,
  options: ApiRequestOptions,
  operation: string
): Promise<AdminCommercePage<TModel>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<AdminCommercePage<TView>>(basePath, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query
    })),
    operation
  )
  return { ...page, content: page.content.map(mapper) }
}

export async function postAdminCommerceAction<TView, TModel>(
  basePath: string,
  id: string,
  action: string,
  body: Record<string, unknown> | undefined,
  mapper: (view: TView) => TModel,
  options: ApiRequestOptions,
  operation: string
): Promise<TModel> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<TView>(`${basePath}/${encodeURIComponent(id)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    operation
  )
  return mapper(view)
}
