import type { MessageFetcher } from '../features/message/api/messages'
import { useNuxtApp } from '#imports'
import type {
  MessageSocketClient,
  MessageSocketClientFactory,
  MessageSocketSubscriptionHandle
} from '../features/message/realtime/message-socket'

/**
 * 严格的客户端运行时容器。
 *
 * STOMP client、subscription、Promise 和请求 epoch 都不会进入 Pinia state，
 * 因而不会被 Nuxt 序列化或参与 hydration。
 */
export interface MessageCenterClientRuntime {
  client: MessageSocketClient | null
  messagesSub: MessageSocketSubscriptionHandle | null
  readSub: MessageSocketSubscriptionHandle | null
  readBulkSub: MessageSocketSubscriptionHandle | null
  unsubscribeConnection: (() => void) | null
  connectingPromise: Promise<void> | null
  readyPromise: Promise<void> | null
  readyUserId: string | null
  conversationLoadToken: number
  historyLoadToken: number
  accountEpoch: number
  tempIdCounter: number
  fetcher?: MessageFetcher
  apiBase?: string
  wsBase?: string
  clientOverride?: MessageSocketClient
  clientFactory?: MessageSocketClientFactory
  transportOverridesEnabled: boolean
}

const runtimes = new WeakMap<object, MessageCenterClientRuntime>()

function createRuntime(): MessageCenterClientRuntime {
  return {
  client: null,
  messagesSub: null,
  readSub: null,
  readBulkSub: null,
  unsubscribeConnection: null,
  connectingPromise: null,
  readyPromise: null,
  readyUserId: null,
  conversationLoadToken: 0,
  historyLoadToken: 0,
  accountEpoch: 0,
  tempIdCounter: -1,
  fetcher: undefined,
  apiBase: undefined,
  wsBase: undefined,
  clientOverride: undefined,
  clientFactory: undefined,
  transportOverridesEnabled: false
  }
}

export function useMessageCenterClientRuntime(): MessageCenterClientRuntime {
  const app = useNuxtApp()
  let runtime = runtimes.get(app)
  if (!runtime) { runtime = createRuntime(); runtimes.set(app, runtime) }
  return runtime
}
