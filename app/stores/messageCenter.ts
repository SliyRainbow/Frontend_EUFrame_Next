import { defineStore } from 'pinia'
import type { ChatMessageDTO, ConversationDTO } from '../features/message/api/messages'
import { isValidId, normalizeId, type ApiId } from '../utils/id'

function normalizeMessage(message: ChatMessageDTO): ChatMessageDTO {
  return {
    ...message,
    id: normalizeId(message.id as ApiId, 'message id'),
    senderId: normalizeId(message.senderId as ApiId, 'sender id'),
    receiverId: normalizeId(message.receiverId as ApiId, 'receiver id')
  }
}

export interface MessageCenterState {
  conversations: ConversationDTO[]
  conversationPage: number
  hasMoreConversations: boolean
  unreadTotal: number
  notificationUnreadTotal: number
  pending: boolean
  error: unknown
  activeOtherUserId: string | null
  activeMessages: ChatMessageDTO[]
  activePending: boolean
  activeLoadingMore: boolean
  activeHasMore: boolean
  activeError: unknown
  connected: boolean
  /** Account whose initial REST inbox has loaded. Socket readiness is tracked independently. */
  initializedUserId: string | null
}

export const useMessageCenterStore = defineStore('message-center', {
  state: (): MessageCenterState => ({
    conversations: [],
    conversationPage: 0,
    hasMoreConversations: false,
    unreadTotal: 0,
    notificationUnreadTotal: 0,
    pending: false,
    error: null,
    activeOtherUserId: null,
    activeMessages: [],
    activePending: false,
    activeLoadingMore: false,
    activeHasMore: false,
    activeError: null,
    connected: false,
    initializedUserId: null
  }),

  getters: {
    hasUnread: state => state.unreadTotal > 0,
    totalUnread: state => state.unreadTotal + state.notificationUnreadTotal,
    hasAnyUnread: state => state.unreadTotal + state.notificationUnreadTotal > 0
  },

  actions: {
    resetForAccount() {
      this.$reset()
    },

    upsertConversationFromMessage(
      msg: ChatMessageDTO,
      currentUserId: ApiId,
      reading = true,
      fallbackUserName?: (userId: string) => string
    ) {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      const otherId = normalized.senderId === currentId ? normalized.receiverId : normalized.senderId
      const list = this.conversations.slice()
      const idx = list.findIndex(c => c.otherUserId === otherId)
      const isIncoming = normalized.receiverId === currentId
      const shouldBumpUnread = isIncoming && (!reading || this.activeOtherUserId !== otherId)

      if (idx >= 0) {
        const old = list[idx]
        if (!old) return
        list.splice(idx, 1)
        list.unshift({
          ...old,
          lastMessageId: isValidId(normalized.id) ? normalized.id : old.lastMessageId,
          lastMessage: normalized.content,
          time: normalized.createdAt,
          unreadCount: shouldBumpUnread ? old.unreadCount + 1 : old.unreadCount
        })
      } else {
        list.unshift({
          otherUserId: otherId,
          otherUserName: fallbackUserName ? fallbackUserName(otherId) : `用户 ${otherId}`,
          otherUserAvatar: '',
          lastMessageId: isValidId(normalized.id) ? normalized.id : undefined,
          lastMessage: normalized.content,
          time: normalized.createdAt,
          unreadCount: shouldBumpUnread ? 1 : 0
        })
      }
      this.conversations = list
      if (shouldBumpUnread) this.unreadTotal += 1
    },

    replacePendingMessage(
      msg: ChatMessageDTO,
      currentUserId: ApiId,
      fallbackUserName?: (userId: string) => string
    ): boolean {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      if (!normalized.clientId || normalized.senderId !== currentId || this.activeMessages.length === 0) return false
      const idx = this.activeMessages.findIndex(m => m.clientId === normalized.clientId && m.receiverId === normalized.receiverId && !isValidId(m.id))
      if (idx < 0) return false
      const updated = this.activeMessages.slice()
      updated[idx] = { ...normalized, pending: false }
      this.activeMessages = updated
      this.upsertConversationFromMessage(normalized, currentId, true, fallbackUserName)
      return true
    },

    appendIncomingMessage(msg: ChatMessageDTO, currentUserId: ApiId): boolean {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      if (this.activeOtherUserId === null) return false
      const otherId = normalized.senderId === currentId ? normalized.receiverId : normalized.senderId
      if (otherId !== this.activeOtherUserId) return false
      if (!this.activeMessages.some(m => m.id === normalized.id)) {
        this.activeMessages = [...this.activeMessages, normalized]
      }
      return normalized.receiverId === currentId
    },

    markMessageRead(messageId: ApiId) {
      const normalizedId = normalizeId(messageId, 'message id')
      const idx = this.activeMessages.findIndex(m => m.id === normalizedId)
      const old = idx >= 0 ? this.activeMessages[idx] : undefined
      if (!old || old.status === 2) return
      const updated = this.activeMessages.slice()
      updated[idx] = { ...old, status: 2 }
      this.activeMessages = updated
    },

    markConversationReadThrough(readerId: string, readThroughId: string) {
      const boundary = BigInt(normalizeId(readThroughId, 'read through id'))
      this.activeMessages = this.activeMessages.map(message => isValidId(message.id) && message.receiverId === readerId
        && BigInt(normalizeId(message.id, 'message id')) <= boundary ? { ...message, status: 2 } : message)
    }
  }
})
