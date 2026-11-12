/**
 * 消息中心 REST 服务层：对接 euframe-message 模块的 /api/messages/** 端点。
 *
 * 后端契约（参考 euframe-message MessageController）：
 *   GET  /api/messages/conversations              -> Result<ConversationDTO[]>
 *   GET  /api/messages/unread-total               -> Result<{ total: number }>
 *   GET  /api/messages/history?withUserId=&page=&size=  -> Result<{ list, page, size, total, hasMore }>
 *   POST /api/messages/conversations/{otherUserId}/read -> Result<{ updated: number }>
 *
 * 数据传输与错误处理统一走 [services/http](../http.ts)：fetcher 注入、buildOptions、unwrap，
 * 失败响应会经过全局错误钩子（plugins/http-errors.client.ts）。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { decodeTransportText } from '../../../utils/html-escape'

/** 历史命名保留：消息域的 fetcher 类型其实就是通用 Fetcher，给老调用方一个稳定 import 名。 */
export type MessageFetcher = Fetcher

export interface ConversationDTO {
  otherUserId: string
  otherUserName: string
  otherUserAvatar: string
  lastMessage: string
  /** ISO LocalDateTime 字符串，如 "2026-05-16T10:23:45" */
  time: string
  unreadCount: number
}

/** 后端 ChatMessage entity 在前端的形态。type=1 为私信，status: 0=未送达 1=已送达 2=已读，-1=本端发送失败（仅前端） */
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
  /** 仅前端字段：本端发出但 echo 还没到的占位消息，UI 显示为"发送中"。 */
  pending?: boolean
}

type ApiConversationDTO = Omit<ConversationDTO, 'otherUserId'> & { otherUserId: ApiId }
type ApiChatMessageDTO = Omit<ChatMessageDTO, 'id' | 'senderId' | 'receiverId'> & {
  id: ApiId
  senderId: ApiId
  receiverId: ApiId
}

function mapConversation(value: ApiConversationDTO): ConversationDTO {
  return { ...value, lastMessage: decodeTransportText(value.lastMessage), otherUserId: normalizeId(value.otherUserId, 'other user id') }
}

function mapChatMessage(value: ApiChatMessageDTO): ChatMessageDTO {
  return {
    ...value,
    content: decodeTransportText(value.content),
    id: normalizeId(value.id, 'message id'),
    senderId: normalizeId(value.senderId, 'sender id'),
    receiverId: normalizeId(value.receiverId, 'receiver id')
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
      '/api/messages/conversations',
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
      '/api/messages/unread-total',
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
      '/api/messages/history',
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
  options: MessageServiceOptions
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<{ updated: number }>(
      `/api/messages/conversations/${encodeURIComponent(normalizeId(otherUserId, 'other user id'))}/read`,
      buildOptions({ apiBase: options.apiBase, method: 'POST' })
    ),
    'api.message.markConversationAsRead'
  )
  return Number(data?.updated) || 0
}
