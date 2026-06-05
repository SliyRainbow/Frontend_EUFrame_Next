/**
 * 消息中心业务态：模块级单例（参考 [useAuthSession](./useAuthSession.ts)、[useCheckIn](./useCheckIn.ts)）。
 *
 * 职责：
 *   - 在登录后自动连接全局 STOMP 通道，订阅 /user/queue/messages、/user/queue/read、/user/queue/read-bulk
 *   - 缓存会话列表 / 全局未读数 / 当前活跃会话的历史消息
 *   - 提供 sendMessage / markRead / openConversation 给 UI 调用，UI 不直接 import service
 *   - 乐观 UI：sendMessage 立刻把"pending"消息插入活跃会话，等服务端 echo（带 clientId）回来再替换
 *
 * 自动连接策略（与 useCheckIn 同款）：
 *   不在模块级监听 isAuthenticated，由首个调用方（顶栏 / 消息中心页）通过
 *   watch(isAuthenticated) 决定连/断。这样在 SSR + 多消费者 + 测试场景下闭包都不会错位。
 *
 * 重连恢复：
 *   底层 STOMP 自带自动重连，但 subscribe 不会自动恢复。我们用 onReady 在每次底层 CONNECT
 *   触发时重建三条订阅，保证断网→恢复后业务无感。
 *
 * TODO（P2 拆分计划，留待下一轮专门处理）：
 *   当前 565 行混合了 [连接管理] + [会话缓存] + [乐观 UI] 三类职责。建议拆为：
 *     - useMessageSocket   —— 封装 STOMP 连接 / 重连 / 三条订阅
 *     - useMessageCache    —— conversations / unreadTotal / activeMessages 等本地态
 *     - useMessageCenter   —— 薄薄的 facade，对外保留现有 API，内部组合上面两个
 *   拆分时要同步迁移 useMessageCenter.test.ts (21KB)，整批做更稳妥，不在本轮安全清理里碰。
 */
import { computed, ref, shallowRef } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchConversations,
  fetchHistory,
  fetchUnreadTotal,
  markConversationAsRead,
  type ChatMessageDTO,
  type ConversationDTO,
  type MessageFetcher
} from '../../services/message/message-service'
import {
  createMessageSocketClient,
  type MessageSocketClient,
  type MessageSocketClientFactory,
  type MessageSocketSubscriptionHandle
} from '../../services/message/message-socket'
import { useAuthSession, registerLogoutHook } from '../auth/useAuthSession'

export interface UseMessageCenterOptions {
  /** 测试桩件：替换默认的 $fetch */
  fetcher?: MessageFetcher
  /** 测试桩件：覆盖 useRuntimeConfig 的 apiBase */
  apiBase?: string
  /** 测试桩件：注入预先构造好的 socket client */
  clientOverride?: MessageSocketClient
  /** 测试钩子：把它透传给 createMessageSocketClient 的 clientFactory */
  clientFactory?: MessageSocketClientFactory
}

const conversations = ref<ConversationDTO[]>([])
const unreadTotal = ref(0)
const pending = ref(false)
const error = ref<unknown>(null)
const activeOtherUserId = ref<number | null>(null)
const activeMessages = ref<ChatMessageDTO[]>([])
const activePending = ref(false)
const activeError = ref<unknown>(null)
const connected = ref(false)

const client = shallowRef<MessageSocketClient | null>(null)
let messagesSub: MessageSocketSubscriptionHandle | null = null
let readSub: MessageSocketSubscriptionHandle | null = null
let readBulkSub: MessageSocketSubscriptionHandle | null = null
let unsubscribeReady: (() => void) | null = null
let connectingPromise: Promise<void> | null = null

// 单调递增的会话 token：每开一个会话就 +1，正在 await 的 fetchHistory 拿着旧值，
// 收到响应时如果 token 已变，直接丢弃，避免覆盖更新的状态（解决"切换会话竞态"）
let conversationLoadToken = 0

function resetState() {
  conversations.value = []
  unreadTotal.value = 0
  pending.value = false
  error.value = null
  activeOtherUserId.value = null
  activeMessages.value = []
  activePending.value = false
  activeError.value = null
}

/**
 * 登出清理：tear down 所有订阅、断开 STOMP 连接、清空状态。
 * 注册到 useAuthSession.logout：保证切换账号时不会带上一个用户的会话残留。
 */
function disposeOnLogout() {
  tearDownSubs()
  const c = client.value
  if (c) {
    void c.disconnect().catch(() => undefined)
    client.value = null
  }
  connectingPromise = null
  resetState()
}

registerLogoutHook(disposeOnLogout)

function tearDownSubs() {
  try { messagesSub?.unsubscribe() } catch (_e) { /* 忽略：断连后 unsubscribe 可能抛错 */ }
  try { readSub?.unsubscribe() } catch (_e) { /* 同上 */ }
  try { readBulkSub?.unsubscribe() } catch (_e) { /* 同上 */ }
  messagesSub = null
  readSub = null
  readBulkSub = null
  if (unsubscribeReady) {
    try { unsubscribeReady() } catch (_e) { /* ignore */ }
    unsubscribeReady = null
  }
}

function upsertConversationFromIncoming(msg: ChatMessageDTO, currentUserId: number) {
  const otherId = msg.senderId === currentUserId ? msg.receiverId : msg.senderId
  const list = conversations.value.slice()
  const idx = list.findIndex((c) => c.otherUserId === otherId)
  const isIncoming = msg.receiverId === currentUserId
  // 如果不是当前活跃会话窗口里的消息，未读 +1
  const shouldBumpUnread = isIncoming && activeOtherUserId.value !== otherId

  if (idx >= 0) {
    const old = list[idx]
    if (!old) return
    list.splice(idx, 1)
    list.unshift({
      ...old,
      lastMessage: msg.content,
      time: msg.createdAt,
      unreadCount: shouldBumpUnread ? old.unreadCount + 1 : old.unreadCount
    })
  } else {
    // 新会话：用户名占位等待下次 loadConversations 补全
    list.unshift({
      otherUserId: otherId,
      otherUserName: `用户 ${otherId}`,
      otherUserAvatar: '',
      lastMessage: msg.content,
      time: msg.createdAt,
      unreadCount: shouldBumpUnread ? 1 : 0
    })
  }
  conversations.value = list
  if (shouldBumpUnread) unreadTotal.value += 1
}

/**
 * 给本端"乐观 UI"占位生成临时 id。负数避免和后端真实自增 id（正数）冲突，
 * 同时用 `tmp-<rand>` 作为 clientId 让后端透传。
 */
function makeClientId(): string {
  const rand = Math.random().toString(36).slice(2, 10)
  const t = Date.now().toString(36)
  return `tmp-${t}-${rand}`
}
let tempIdCounter = -1
function nextTempId(): number {
  // 用负值，确保和真实 id 不会撞
  return tempIdCounter--
}

export function useMessageCenter(options: UseMessageCenterOptions = {}) {
  const { authToken, currentUser } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = options.apiBase ?? (config.public.apiBase as string | undefined)
  // WS 必须直连后端绝对地址，不走 nitro proxy（proxy 不支持 Upgrade 头）
  const wsBase = (config.public.wsBase as string | undefined) || 'http://localhost:8080'

  function buildServiceOptions(token: string) {
    const opts: { token: string; fetcher?: MessageFetcher; apiBase?: string } = { token }
    if (apiBase) opts.apiBase = apiBase
    if (options.fetcher) opts.fetcher = options.fetcher
    return opts
  }

  function ensureClient(): MessageSocketClient {
    if (client.value) return client.value
    if (options.clientOverride) {
      client.value = options.clientOverride
      return options.clientOverride
    }
    const created = createMessageSocketClient({
      wsBase,
      authToken: authToken.value ?? undefined,
      clientFactory: options.clientFactory
    })
    client.value = created
    return created
  }

  /**
   * 处理一条入站消息：包括别人发来的、以及我自己另一个端发的、以及我本端的 echo。
   * 抽出来是因为 onReady 重连恢复时要重新挂这个 handler。
   */
  function handleIncomingMessage(msg: ChatMessageDTO, myId: number, c: MessageSocketClient) {
    // 1) 本端发送的回声：clientId 命中 pending 占位，做无闪烁替换
    if (msg.clientId && msg.senderId === myId && activeMessages.value.length > 0) {
      const idx = activeMessages.value.findIndex((m) => m.clientId === msg.clientId && m.pending)
      if (idx >= 0) {
        const updated = activeMessages.value.slice()
        // 后端 echo 不带 pending 标志，且 id 是真实自增 id；clientId 留着便于幂等
        updated[idx] = { ...msg, pending: false }
        activeMessages.value = updated
        // 同步会话列表 lastMessage / time（用真实 createdAt 取代本端的本地时间）
        upsertConversationFromIncoming(msg, myId)
        return
      }
    }

    // 2) 推送进来的消息可能是别人发的、也可能是自己另一个端发的；都进会话流
    if (activeOtherUserId.value !== null) {
      const otherId = msg.senderId === myId ? msg.receiverId : msg.senderId
      if (otherId === activeOtherUserId.value) {
        // 重复保护：万一同一条 id 已经在列表里（比如多端同步 + 历史接力），就不再追加
        if (!activeMessages.value.some((m) => m.id === msg.id)) {
          activeMessages.value = [...activeMessages.value, msg]
        }
        // 如果窗口正打开，立刻 ack（且仅对收到的别人发的消息）
        if (msg.receiverId === myId) {
          try { c.ack(msg.id) } catch (_e) { /* 忽略：未连接时 ack 是 noop */ }
        }
      }
    }
    upsertConversationFromIncoming(msg, myId)
  }

  /**
   * 单条已读回执：别人把我发的某条消息标已读了 → 把活跃会话里那条的 status 升到 2。
   */
  function handleReadReceipt(messageId: number) {
    const idx = activeMessages.value.findIndex((m) => m.id === messageId)
    if (idx < 0) return
    const updated = activeMessages.value.slice()
    const old = updated[idx]
    if (!old) return
    if (old.status === 2) return // 幂等：已经是已读就不必重复刷
    updated[idx] = { ...old, status: 2 }
    activeMessages.value = updated
  }

  /**
   * 批量已读回执：对方打开会话调了 markConversationAsRead → 我这一段消息全部升级为已读。
   * 解决 bug 1：A 发出的旧消息在 B 未重新进入页面时永远停在"已送达"。
   */
  function handleReadBulk(messageIds: number[]) {
    if (messageIds.length === 0) return
    const idSet = new Set(messageIds)
    let touched = false
    const updated = activeMessages.value.map((m) => {
      if (idSet.has(m.id) && m.status !== 2) {
        touched = true
        return { ...m, status: 2 }
      }
      return m
    })
    if (touched) activeMessages.value = updated
  }

  /**
   * 重新挂三条订阅。每次底层 STOMP CONNECT 都会调一次（首次连接 / 自动重连）。
   */
  function attachSubscriptions(c: MessageSocketClient) {
    const me = currentUser.value
    if (!me) return
    const myId = Number(me.id)
    if (!Number.isFinite(myId)) return

    // 先 tear-down 旧订阅再挂新订阅，免得重连时残留两份订阅
    try { messagesSub?.unsubscribe() } catch (_e) { /* ignore */ }
    try { readSub?.unsubscribe() } catch (_e) { /* ignore */ }
    try { readBulkSub?.unsubscribe() } catch (_e) { /* ignore */ }

    messagesSub = c.subscribeMessages((msg) => handleIncomingMessage(msg, myId, c))
    readSub = c.subscribeRead((messageId) => handleReadReceipt(messageId))
    readBulkSub = c.subscribeReadBulk((ids) => handleReadBulk(ids))
  }

  async function connect() {
    if (typeof window === 'undefined') return
    if (!authToken.value) return
    if (connectingPromise) return connectingPromise
    if (client.value && connected.value) return

    const c = ensureClient()
    connectingPromise = c.connect()
      .then(() => {
        connected.value = true

        // 注册 ready 回调：每次底层 CONNECT（首次 + 重连）都会触发一次。
        // onReady 内部对"已连接时"会立刻同步触发一次，所以这里覆盖了首次连接的订阅挂载。
        if (unsubscribeReady) {
          try { unsubscribeReady() } catch (_e) { /* ignore */ }
        }
        if (typeof c.onReady === 'function') {
          unsubscribeReady = c.onReady(() => {
            connected.value = true
            attachSubscriptions(c)
          })
        } else {
          // 兼容：旧 fake socket 没有 onReady 时退化为一次性挂载
          attachSubscriptions(c)
        }
      })
      .catch((err) => {
        error.value = err
        connected.value = false
      })
      .finally(() => {
        connectingPromise = null
      })
    return connectingPromise
  }

  async function disconnect() {
    tearDownSubs()
    connected.value = false
    if (!client.value) return
    try {
      await client.value.disconnect()
    } catch (_e) {
      // 忽略：disconnect 异常不影响 UI
    } finally {
      client.value = null
    }
  }

  async function loadConversations() {
    const token = authToken.value
    if (!token) {
      resetState()
      return
    }
    pending.value = true
    error.value = null
    try {
      const fresh = await fetchConversations(buildServiceOptions(token))
      // 保留正在浏览的占位会话。
      //
      // 来源 bug：用户从作者卡片"私信"按钮进消息中心时，URL 是
      // /messages?with=N&name=...，consumeWithQuery 会先 seedConversation 塞一条本地占位
      // （后端还没存这条会话——A 和 B 第一次接触）。如果此时正好有另一条 loadConversations
      // 在进行中（比如 ensureReady 跑的那条还没回来），它的响应回来时会把整个 conversations
      // 数组替换成后端结果（不含占位项），computed activeConversation 立刻找不到匹配，
      // 整个 chat 面板被 v-if="activeConversation" 隐藏，用户感觉"私信窗口没创建出来"。
      //
      // 这里把当前 active 但不在后端列表里的那条本地记录原样拼回去，避免任何并发刷新冲掉它。
      const activeId = activeOtherUserId.value
      if (activeId !== null && !fresh.some((c) => c.otherUserId === activeId)) {
        const placeholder = conversations.value.find((c) => c.otherUserId === activeId)
        if (placeholder) {
          conversations.value = [placeholder, ...fresh]
          return
        }
      }
      conversations.value = fresh
    } catch (err) {
      error.value = err
    } finally {
      pending.value = false
    }
  }

  async function refreshUnreadTotal() {
    const token = authToken.value
    if (!token) {
      unreadTotal.value = 0
      return
    }
    try {
      unreadTotal.value = await fetchUnreadTotal(buildServiceOptions(token))
    } catch (err) {
      error.value = err
    }
  }

  async function openConversation(otherUserId: number) {
    // 同会话短路：再次点击同一个对话方时，UI 不应被全量清空再重新拉一遍——
    // TransitionGroup 会把所有现存气泡判定为 leave，造成视觉上的"乱飘"。
    // socket 仍然在线推送新消息，无需主动 refetch；如果用户真的需要刷新，关闭再开即可。
    if (activeOtherUserId.value === otherUserId) return

    // 切到新会话先升 token，旧 fetchHistory 的响应回来会被丢弃
    const token = ++conversationLoadToken
    activeOtherUserId.value = otherUserId
    activeMessages.value = []
    activeError.value = null
    const auth = authToken.value
    if (!auth) return
    activePending.value = true
    try {
      const page = await fetchHistory({ withUserId: otherUserId, page: 0, size: 30 }, buildServiceOptions(auth))
      // 竞态保护：await 期间用户切换了会话/重置了状态 → 直接丢弃这次响应
      if (token !== conversationLoadToken) return
      if (activeOtherUserId.value !== otherUserId) return

      // await 期间可能已经通过 socket 收到了实时消息（被插入 activeMessages）。
      // 用 id-set 合并，按 id 升序输出，保留两边都有的；pending 占位（id<0）放到最后
      const realIds = new Set<number>()
      const merged: ChatMessageDTO[] = []
      for (const m of page.list) {
        if (!realIds.has(m.id)) {
          realIds.add(m.id)
          merged.push(m)
        }
      }
      const stragglers: ChatMessageDTO[] = []
      for (const m of activeMessages.value) {
        if (m.pending || m.id < 0) {
          stragglers.push(m)
          continue
        }
        if (!realIds.has(m.id)) {
          realIds.add(m.id)
          merged.push(m)
        }
      }
      // 按 id 升序排（id 是数据库自增，等价于时间顺序）
      merged.sort((a, b) => a.id - b.id)
      activeMessages.value = [...merged, ...stragglers]

      // 后端整段标已读：UI 立刻把这个会话的未读数清零，全局未读减去对应数量
      const target = conversations.value.find((c) => c.otherUserId === otherUserId)
      if (target && target.unreadCount > 0) {
        const drop = target.unreadCount
        conversations.value = conversations.value.map((c) =>
          c.otherUserId === otherUserId ? { ...c, unreadCount: 0 } : c
        )
        unreadTotal.value = Math.max(0, unreadTotal.value - drop)
      }
      void markConversationAsRead(otherUserId, buildServiceOptions(auth)).catch(() => undefined)
    } catch (err) {
      if (token !== conversationLoadToken) return
      activeError.value = err
    } finally {
      if (token === conversationLoadToken) {
        activePending.value = false
      }
    }
  }

  function closeConversation() {
    conversationLoadToken++ // 让任何还在 await 的 fetchHistory 失效
    activeOtherUserId.value = null
    activeMessages.value = []
  }

  /**
   * 从外部入口（作者卡片"私信"按钮等）跳进消息中心时调用：
   * 如果该用户还不在会话列表里，先插一个临时占位项（unreadCount=0），保证 UI 有得选；
   * 用户发出第一条消息后，下一次 loadConversations() 会被后端真正写进去并补全头像/昵称。
   * 已存在的会话只更新临时显示名（如果传了），其他字段保持后端权威值不动。
   */
  function seedConversation(otherUserId: number, displayName?: string) {
    const existing = conversations.value.find((c) => c.otherUserId === otherUserId)
    if (existing) {
      if (displayName && (!existing.otherUserName || existing.otherUserName.startsWith('用户 '))) {
        conversations.value = conversations.value.map((c) =>
          c.otherUserId === otherUserId ? { ...c, otherUserName: displayName } : c
        )
      }
      return
    }
    conversations.value = [
      {
        otherUserId,
        otherUserName: displayName && displayName.trim() ? displayName : `用户 ${otherUserId}`,
        otherUserAvatar: '',
        lastMessage: '',
        time: new Date().toISOString(),
        unreadCount: 0
      },
      ...conversations.value
    ]
  }

  /**
   * 乐观 UI 发送：
   *   1. 本地立刻插入一条 pending 消息（负值 id + clientId 双标记）
   *   2. 通过 socket 发出，clientId 由后端原样回带在 echo
   *   3. echo 到达时 handleIncomingMessage 用 clientId 找到 pending 占位，原地替换
   *   4. 任何阶段失败 → 把占位 status 改为 -1（"发送失败"），UI 可以提示重试
   */
  function sendMessage(content: string) {
    const otherId = activeOtherUserId.value
    if (otherId === null) throw new Error('未选中会话')
    const trimmed = content.trim()
    if (!trimmed) return

    const me = currentUser.value
    const myId = Number(me?.id ?? 0)
    if (!Number.isFinite(myId) || myId <= 0) {
      throw new Error('未登录，无法发送私信')
    }

    const clientId = makeClientId()
    const placeholder: ChatMessageDTO = {
      id: nextTempId(),
      senderId: myId,
      receiverId: otherId,
      content: trimmed,
      type: 1,
      status: 1,
      createdAt: new Date().toISOString(),
      clientId,
      pending: true
    }
    activeMessages.value = [...activeMessages.value, placeholder]
    // 同步会话列表，让左侧"最近一条"立刻刷新
    upsertConversationFromIncoming(placeholder, myId)

    const c = ensureClient()
    try {
      c.sendMessage({ receiverId: otherId, content: trimmed, clientId })
    } catch (err) {
      // 标这条占位为发送失败（status=-1），UI 可显示重试按钮（本期暂不做 UI，但状态先打上）
      const idx = activeMessages.value.findIndex((m) => m.clientId === clientId)
      if (idx >= 0) {
        const updated = activeMessages.value.slice()
        const old = updated[idx]
        if (old) {
          updated[idx] = { ...old, status: -1, pending: false }
          activeMessages.value = updated
        }
      }
      throw err
    }
  }

  async function ensureReady() {
    // WS 鉴权用短期 ticket（HttpOnly cookie 在 STOMP 子协议下读不到）。
    // 已有内存 token 时也 refresh 一次，避免刷新页面后 token 过期。
    if (!authToken.value) {
      const session = useAuthSession()
      await session.ensureWebSocketTicket()
    }
    if (!authToken.value) return
    await connect()
    await Promise.all([loadConversations(), refreshUnreadTotal()])
  }

  return {
    // 状态
    conversations,
    unreadTotal,
    pending,
    error,
    activeOtherUserId,
    activeMessages,
    activePending,
    activeError,
    connected,
    hasUnread: computed(() => unreadTotal.value > 0),
    // 行为
    connect,
    disconnect,
    loadConversations,
    refreshUnreadTotal,
    openConversation,
    closeConversation,
    seedConversation,
    sendMessage,
    ensureReady,
    /** 清空模块级状态——通常在登出 watcher 里调用 */
    clearMessageCenter: () => {
      void disconnect()
      resetState()
    }
  }
}
