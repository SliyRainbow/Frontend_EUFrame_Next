import { useNuxtApp } from '#imports'
import type { Fetcher } from '../services/http'

/** Promise 与请求轮次按 NuxtApp 实例隔离，避免 SSR 跨请求共享可变状态且不进入 Pinia hydration。 */
export interface CheckInClientRuntime {
  readyPromise: Promise<void> | null
  readyUserId: string | null
  accountEpoch: number
  fetcher?: Fetcher
  apiBase?: string
  transportOverridesEnabled: boolean
}

const runtimes = new WeakMap<object, CheckInClientRuntime>()

function createRuntime(): CheckInClientRuntime {
  return {
    readyPromise: null,
    readyUserId: null,
    accountEpoch: 0,
    fetcher: undefined,
    apiBase: undefined,
    transportOverridesEnabled: false
  }
}

export function useCheckInClientRuntime(): CheckInClientRuntime {
  const app = useNuxtApp()
  let runtime = runtimes.get(app)
  if (!runtime) {
    runtime = createRuntime()
    runtimes.set(app, runtime)
  }
  return runtime
}
