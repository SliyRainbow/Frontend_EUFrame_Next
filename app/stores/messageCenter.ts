import { defineStore } from 'pinia'
import type { ChatMessageDTO, ConversationDTO } from '../features/message/api/messages'
import { formatMessagePreview, isImageMessageType } from '../features/message/model/preview'
import { isValidId, normalizeId, type ApiId } from '../utils/id'

function normalizeMessage(message: ChatMessageDTO): ChatMessageDTO {
  return {
    ...message,
    content: message.content ?? '',
    id: normalizeId(message.id as ApiId, 'message id'),
    senderId: normalizeId(message.senderId as ApiId, 'sender id'),
    receiverId: normalizeId(message.receiverId as ApiId, 'receiver id'),
    mediaAssetId: message.mediaAssetId != null ? normalizeId(message.mediaAssetId as ApiId, 'media asset id') : null,
    recalledAt: message.recalledAt ?? null
  }
}

export type ConversationPreviewFormatter = (message: ChatMessageDTO, currentUserId: string) => string
export type ConversationItemPreviewFormatter = (conversation: ConversationDTO, currentUserId: string | null) => string

function defaultConversationPreview(message: ChatMessageDTO, currentUserId: string): string {
  return formatMessagePreview(message, currentUserId)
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
      fallbackUserName?: (userId: string) => string,
      formatPreview: ConversationPreviewFormatter = defaultConversationPreview
    ) {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      const otherId = normalized.senderId === currentId ? normalized.receiverId : normalized.senderId
      const list = this.conversations.slice()
      const idx = list.findIndex(c => c.otherUserId === otherId)
      const isIncoming = normalized.receiverId === currentId
      const shouldBumpUnread = isIncoming && (!reading || this.activeOtherUserId !== otherId)
      const preview = formatPreview(normalized, currentId)
      const lastMessageType = normalized.mediaAssetId || isImageMessageType(normalized.type) ? 'IMAGE' : 'TEXT'
      const lastMessageRecalled = Boolean(normalized.recalledAt)

      if (idx >= 0) {
        const old = list[idx]
        if (!old) return
        list.splice(idx, 1)
        list.unshift({
          ...old,
          lastMessageId: isValidId(normalized.id) ? normalized.id : old.lastMessageId,
          lastMessage: preview,
          lastMessageType,
          lastMessageRecalled,
          lastMessageSenderId: normalized.senderId,
          time: normalized.createdAt,
          unreadCount: shouldBumpUnread ? old.unreadCount + 1 : old.unreadCount
        })
      } else {
        list.unshift({
          otherUserId: otherId,
          otherUserName: fallbackUserName ? fallbackUserName(otherId) : `用户 ${otherId}`,
          otherUserAvatar: '',
          lastMessageId: isValidId(normalized.id) ? normalized.id : undefined,
          lastMessage: preview,
          lastMessageType,
          lastMessageRecalled,
          lastMessageSenderId: normalized.senderId,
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
      fallbackUserName?: (userId: string) => string,
      formatPreview: ConversationPreviewFormatter = defaultConversationPreview
    ): boolean {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      if (!normalized.clientId || normalized.senderId !== currentId || this.activeMessages.length === 0) return false
      const idx = this.activeMessages.findIndex(m => m.clientId === normalized.clientId && m.receiverId === normalized.receiverId && !isValidId(m.id))
      if (idx < 0) return false
      const updated = this.activeMessages.slice()
      updated[idx] = { ...normalized, pending: false }
      this.activeMessages = updated
      this.upsertConversationFromMessage(normalized, currentId, true, fallbackUserName, formatPreview)
      return true
    },

    applyMessageRecalled(
      msg: ChatMessageDTO,
      currentUserId: ApiId,
      formatPreview: ConversationPreviewFormatter = defaultConversationPreview
    ) {
      const normalized = normalizeMessage(msg)
      const currentId = normalizeId(currentUserId, 'current user id')
      const recalledAt = normalized.recalledAt ?? new Date().toISOString()
      const recalledMsg: ChatMessageDTO = {
        ...normalized,
        content: '',
        mediaAssetId: null,
        recalledAt,
        pending: false
      }
      const msgIdx = this.activeMessages.findIndex(m => m.id === recalledMsg.id)
      if (msgIdx >= 0) {
        const existing = this.activeMessages[msgIdx]!
        const updated = this.activeMessages.slice()
        updated[msgIdx] = {
          ...existing,
          ...recalledMsg,
          status: existing.status === 2 ? 2 : recalledMsg.status
        }
        this.activeMessages = updated
      }
      const otherId = recalledMsg.senderId === currentId ? recalledMsg.receiverId : recalledMsg.senderId
      const convIdx = this.conversations.findIndex(c => c.otherUserId === otherId)
      if (convIdx >= 0) {
        const conv = this.conversations[convIdx]!
        if (!conv.lastMessageId || conv.lastMessageId === recalledMsg.id) {
          const list = this.conversations.slice()
          list[convIdx] = {
            ...conv,
            lastMessage: formatPreview(recalledMsg, currentId),
            lastMessageType: recalledMsg.mediaAssetId || isImageMessageType(recalledMsg.type) ? 'IMAGE' : 'TEXT',
            lastMessageRecalled: true,
            lastMessageSenderId: recalledMsg.senderId
          }
          this.conversations = list
        }
      }
    },

    refreshConversationPreviews(
      currentUserId: string | null,
      formatItem: ConversationItemPreviewFormatter
    ) {
      let changed = false
      const next = this.conversations.map((conversation) => {
        const formatted = formatItem(conversation, currentUserId)
        if (formatted === conversation.lastMessage) return conversation
        changed = true
        return { ...conversation, lastMessage: formatted }
      })
      if (changed) this.conversations = next
    },

    removeConversation(otherUserId: ApiId) {
      const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
      const target = this.conversations.find(c => c.otherUserId === normalizedOtherUserId)
      if (target) {
        this.conversations = this.conversations.filter(c => c.otherUserId !== normalizedOtherUserId)
        if (target.unreadCount > 0) {
          this.unreadTotal = Math.max(0, this.unreadTotal - target.unreadCount)
        }
      }
      if (this.activeOtherUserId === normalizedOtherUserId) {
        this.activeOtherUserId = null
        this.activeMessages = []
        this.activePending = false
        this.activeLoadingMore = false
        this.activeHasMore = false
        this.activeError = null
      }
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
        && BigInt(normalizeId(message.id, 'message id')) <= boundary
        ? { ...message, status: 2 }
        : message)
    }
  }
})
