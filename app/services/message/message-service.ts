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
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'

/** 历史命名保留：消息域的 fetcher 类型其实就是通用 Fetcher，给老调用方一个稳定 import 名。 */
export type MessageFetcher = Fetcher

export interface ConversationDTO {
  otherUserId: number
  otherUserName: string
  otherUserAvatar: string
  lastMessage: string
  /** ISO LocalDateTime 字符串，如 "2026-05-16T10:23:45" */
  time: string
  unreadCount: number
}

/** 后端 ChatMessage entity 在前端的形态。type=1 为私信，status: 0=未送达 1=已送达 2=已读，-1=本端发送失败（仅前端） */
export interface ChatMessageDTO {
  id: number
  senderId: number
  receiverId: number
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
  /** Cookie 鉴权下无需传——保留兼容非浏览器调用方（如 WS 子协议） */
  token?: string
}

export async function fetchConversations(options: MessageServiceOptions): Promise<ConversationDTO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<ConversationDTO[]>(
      '/api/messages/conversations',
      buildOptions({ apiBase: options.apiBase, token: options.token })
    ),
    '会话列表加载失败'
  )
}

export async function fetchUnreadTotal(options: MessageServiceOptions): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    fetcher<{ total: number }>(
      '/api/messages/unread-total',
      buildOptions({ apiBase: options.apiBase, token: options.token })
    ),
    '未读消息数加载失败'
  )
  return Number(data?.total) || 0
}

export interface FetchHistoryRequest {
  withUserId: number
  page?: number
  size?: number
}

export async function fetchHistory(
  request: FetchHistoryRequest,
  options: MessageServiceOptions
): Promise<HistoryPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<HistoryPage>(
      '/api/messages/history',
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: {
          withUserId: request.withUserId,
          page: request.page,
          size: request.size
        }
      })
    ),
    '历史消息加载失败'
  )
}

export async function markConversationAsRead(
  otherUserId: number,
  options: MessageServiceOptions
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    fetcher<{ updated: number }>(
      `/api/messages/conversations/${otherUserId}/read`,
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST' })
    ),
    '标记已读失败'
  )
  return Number(data?.updated) || 0
}
