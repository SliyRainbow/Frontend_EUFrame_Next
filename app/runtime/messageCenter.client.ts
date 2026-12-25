import type { ChatMessageDTO, MessageFetcher } from '../features/message/api/messages'
import type { NotificationItem } from '../features/message/api/notifications'
import { useNuxtApp } from '#imports'
import type {
  MessageSocketClient,
  MessageSocketClientFactory,
  MessageSocketSubscriptionHandle
} from '../features/message/realtime/socket'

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
  notificationsSub: MessageSocketSubscriptionHandle | null
  errorsSub: MessageSocketSubscriptionHandle | null
  notificationListeners: Set<(item: NotificationItem) => void>
  unsubscribeConnection: (() => void) | null
  connectingPromise: Promise<void> | null
  readyPromise: Promise<void> | null
  readyUserId: string | null
  conversationLoadToken: number
  earlierLoadToken: number
  historyLoadToken: number
  accountEpoch: number
  localSends: Map<string, ChatMessageDTO>
  subscriptionGeneration: number
  inboxRevision: number
  refreshTimer: ReturnType<typeof setTimeout> | null
  unreadRequest: number
  sends: Map<string, ReturnType<typeof setTimeout>>
  recentDeliveries: Set<string>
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
    notificationsSub: null,
    errorsSub: null,
    notificationListeners: new Set(),
    unsubscribeConnection: null,
    connectingPromise: null,
    readyPromise: null,
    readyUserId: null,
    conversationLoadToken: 0,
    earlierLoadToken: 0,
    historyLoadToken: 0,
    accountEpoch: 0,
    localSends: new Map(),
    subscriptionGeneration: 0,
    inboxRevision: 0,
    refreshTimer: null,
    unreadRequest: 0,
    sends: new Map(),
    recentDeliveries: new Set(),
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
