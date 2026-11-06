import type { Fetcher } from '../http'

export interface AdminServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}
