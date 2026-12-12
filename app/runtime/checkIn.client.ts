import type { Fetcher } from '../services/http'

/** Promise 只在浏览器内存中去重，不进入 Pinia hydration。 */
export interface CheckInClientRuntime {
  readyPromise: Promise<void> | null
  readyUserId: string | null
  accountEpoch: number
  fetcher?: Fetcher
  apiBase?: string
  transportOverridesEnabled: boolean
}

const runtime: CheckInClientRuntime = {
  readyPromise: null,
  readyUserId: null,
  accountEpoch: 0,
  fetcher: undefined,
  apiBase: undefined,
  transportOverridesEnabled: false
}

export function useCheckInClientRuntime(): CheckInClientRuntime {
  return runtime
}
