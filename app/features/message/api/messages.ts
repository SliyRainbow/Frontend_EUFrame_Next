/**
 * 私信会话、历史消息及已读操作的 REST API。
 *
 * 历史查询按排他游标加载，复用共享传输和文本映射。
 */
import { buildOptions, getDefaultFetcher, requestNoContent, unwrap, type Fetcher } from '../../../services/http'
import { isValidId, normalizeId, type ApiId } from '../../../utils/id'
import { decodeTransportText } from '../../../utils/htmlEscape'

export const DM_IMAGE_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const DM_IMAGE_MAX_BYTES = 15 * 1024 * 1024
export const MESSAGE_RECALL_WINDOW_MS = 120_000

/** 历史命名保留：消息域的 fetcher 类型其实就是通用 Fetcher，给老调用方一个稳定 import 名。 */
export type MessageFetcher = Fetcher

export interface ConversationDTO {
  otherUserId: string
  otherUserName: string
  otherUserAvatar: string
  lastMessage: string
  lastMessageId?: string
  lastMessageType?: string | number | null
  lastMessageRecalled?: boolean | null
  lastMessageSenderId?: string | null
  /** ISO LocalDateTime 字符串，如 "2026-05-16T10:23:45" */
  time: string
  unreadCount: number
}

/** 后端 ChatMessage entity 在前端的形态。type=1 为文字私信，type=2 为图片私信；status: 0=未送达 1=已送达 2=已读，-1=本端发送失败（仅前端） */
export interface ChatMessageDTO {
  id: string
  senderId: string
  receiverId: string
  content: string
  type: number
  status: number
  createdAt: string
  /**
   * 客户端临时回声 id：本端发送时本地生成的 uuid，后端在 echo 给"原发送方"时原样回带。
   * 用途：让前端把"pending 占位"和"入库后的真实记录"精确匹配上，做无闪烁替换。
   * 对方收到的副本不会带这个字段。
   */
  clientId?: string
  /** 私有图片媒体资产 ID（PRIVATE_IMAGE），撤回后置空。 */
  mediaAssetId?: string | null
  /** 撤回时间（ISO-8601），非空表示该消息已撤回。 */
  recalledAt?: string | null
  /** 仅前端字段：本端发出但 echo 还没到的占位消息，UI 显示为"发送中"。 */
  pending?: boolean
  /** Delivery is unconfirmed. Retrying reuses the original client ID. */
  unconfirmed?: boolean
  /** 服务端明确拒绝该消息时的业务错误文案（如触发敏感词、禁言或接收方隐私拦截），无需再盲目重试。 */
  errorMessage?: string
}

export type RecallableMessageCandidate = Pick<
  ChatMessageDTO,
  'id' | 'senderId' | 'createdAt' | 'recalledAt' | 'pending' | 'unconfirmed' | 'status'
>

export function getMessageRecallDeadlineMs(
  message: RecallableMessageCandidate,
  currentUserId: string | null | undefined
): number | null {
  if (!currentUserId || message.senderId !== currentUserId) return null
  if (!isValidId(message.id)) return null
  if (message.pending || message.unconfirmed || message.status === -1) return null
  if (message.recalledAt) return null
  const createdAtMs = Date.parse(message.createdAt)
  if (!Number.isFinite(createdAtMs)) return null
  return createdAtMs + MESSAGE_RECALL_WINDOW_MS
}

export function canRecallMessage(
  message: RecallableMessageCandidate,
  currentUserId: string | null | undefined,
  nowMs = Date.now()
): boolean {
  const deadlineMs = getMessageRecallDeadlineMs(message, currentUserId)
  return deadlineMs !== null && nowMs <= deadlineMs
}

type ApiConversationDTO = Omit<ConversationDTO, 'otherUserId' | 'lastMessageId' | 'lastMessageSenderId'> & {
  otherUserId: ApiId
  lastMessageId?: ApiId | null
  lastMessageSenderId?: ApiId | null
}
type ApiChatMessageDTO = Omit<ChatMessageDTO, 'id' | 'senderId' | 'receiverId' | 'mediaAssetId'> & {
  id: ApiId
  senderId: ApiId
  receiverId: ApiId
  mediaAssetId?: ApiId | null
}

function normalizeOptionalId(value: ApiId | null | undefined, field: string): string | null {
  if (value == null) return null
  if (typeof value === 'string' && value.trim() === '') return null
  return normalizeId(value, field)
}

function mapConversation(value: ApiConversationDTO): ConversationDTO {
  const mapped: ConversationDTO = {
    ...value,
    lastMessage: decodeTransportText(value.lastMessage ?? ''),
    otherUserId: normalizeId(value.otherUserId, 'other user id'),
    lastMessageId: undefined,
    lastMessageSenderId: undefined
  }
  if (value.lastMessageId !== undefined) {
    const normalizedLastMessageId = normalizeOptionalId(value.lastMessageId, 'last message id')
    mapped.lastMessageId = normalizedLastMessageId ?? undefined
  } else {
    delete mapped.lastMessageId
  }
  if (value.lastMessageSenderId !== undefined) {
    mapped.lastMessageSenderId = normalizeOptionalId(value.lastMessageSenderId, 'last message sender id')
  } else {
    delete mapped.lastMessageSenderId
  }
  return mapped
}

function mapChatMessage(value: ApiChatMessageDTO): ChatMessageDTO {
  return {
    ...value,
    content: decodeTransportText(value.content ?? ''),
    id: normalizeId(value.id, 'message id'),
    senderId: normalizeId(value.senderId, 'sender id'),
    receiverId: normalizeId(value.receiverId, 'receiver id'),
    mediaAssetId: value.mediaAssetId != null ? normalizeId(value.mediaAssetId, 'media asset id') : null,
    recalledAt: value.recalledAt ?? null
  }
}

export interface HistoryPage {
  list: ChatMessageDTO[]
  page: number
  size: number
  total: number
  hasMore: boolean
}

export interface MessageServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export const CONVERSATION_PAGE_SIZE = 100

export async function fetchConversations(options: MessageServiceOptions, page = 0): Promise<ConversationDTO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const conversations = await unwrap(
    () => fetcher<ApiConversationDTO[]>(
      '/api/v1/messages/conversations',
      buildOptions({ apiBase: options.apiBase, query: { page, size: CONVERSATION_PAGE_SIZE } })
    ),
    'api.message.fetchConversations'
  )
  return (conversations ?? []).map(mapConversation)
}

export async function fetchUnreadTotal(options: MessageServiceOptions): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<{ total: number }>(
      '/api/v1/messages/unread',
      buildOptions({ apiBase: options.apiBase })
    ),
    'api.message.fetchUnreadTotal'
  )
  return Number(data?.total) || 0
}

export interface FetchHistoryRequest {
  withUserId: ApiId
  /** Exclusive cursor for older messages; concurrent arrivals do not shift this boundary. */
  beforeId?: ApiId
  page?: number
  size?: number
}

export async function fetchHistory(
  request: FetchHistoryRequest,
  options: MessageServiceOptions
): Promise<HistoryPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<HistoryPage, 'list'> & { list: ApiChatMessageDTO[] }>(
      '/api/v1/messages/history',
      buildOptions({
        apiBase: options.apiBase,
        query: {
          withUserId: normalizeId(request.withUserId, 'other user id'),
          beforeId: request.beforeId == null ? undefined : normalizeId(request.beforeId, 'message cursor'),
          page: request.page,
          size: request.size
        }
      })
    ),
    'api.message.fetchHistory'
  )
  return { ...page, list: (page.list ?? []).map(mapChatMessage) }
}

export async function markConversationAsRead(
  otherUserId: ApiId,
  throughId: string,
  options: MessageServiceOptions
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<{ updated: number }>(
      `/api/v1/messages/conversations/${encodeURIComponent(normalizeId(otherUserId, 'other user id'))}/read`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', query: { throughId } })
    ),
    'api.message.markConversationAsRead'
  )
  return Number(data?.updated) || 0
}

export async function recallMessage(
  messageId: ApiId,
  options: MessageServiceOptions
): Promise<ChatMessageDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<ApiChatMessageDTO>(
      `/api/v1/messages/${encodeURIComponent(normalizeId(messageId, 'message id'))}/recall`,
      buildOptions({ apiBase: options.apiBase, method: 'POST' })
    ),
    'api.message.recallMessage'
  )
  return mapChatMessage(data)
}

export async function hideConversation(
  otherUserId: ApiId,
  options: MessageServiceOptions
): Promise<void> {
  await requestNoContent(
    `/api/v1/messages/conversations/${encodeURIComponent(normalizeId(otherUserId, 'other user id'))}`,
    { apiBase: options.apiBase, fetcher: options.fetcher, method: 'DELETE' },
    'api.message.hideConversation'
  )
}
