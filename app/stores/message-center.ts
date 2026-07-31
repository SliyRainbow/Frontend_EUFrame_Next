import { defineStore } from 'pinia'
import type { ChatMessageDTO, ConversationDTO } from '../services/message/message-service'

export interface MessageCenterState {
  conversations: ConversationDTO[]
  unreadTotal: number
  pending: boolean
  error: unknown
  activeOtherUserId: number | null
  activeMessages: ChatMessageDTO[]
  activePending: boolean
  activeError: unknown
  connected: boolean
  /** 完成初次连接 + readiness REST 的账号；可安全进入 Nuxt hydration payload。 */
  initializedUserId: string | null
}

export const useMessageCenterStore = defineStore('message-center', {
  state: (): MessageCenterState => ({
    conversations: [],
    unreadTotal: 0,
    pending: false,
    error: null,
    activeOtherUserId: null,
    activeMessages: [],
    activePending: false,
    activeError: null,
    connected: false,
    initializedUserId: null
  }),

  getters: {
    hasUnread: state => state.unreadTotal > 0
  },

  actions: {
    resetForAccount() {
      this.$reset()
    },

    upsertConversationFromMessage(msg: ChatMessageDTO, currentUserId: number) {
      const otherId = msg.senderId === currentUserId ? msg.receiverId : msg.senderId
      const list = this.conversations.slice()
      const idx = list.findIndex(c => c.otherUserId === otherId)
      const isIncoming = msg.receiverId === currentUserId
      const shouldBumpUnread = isIncoming && this.activeOtherUserId !== otherId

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
        list.unshift({
          otherUserId: otherId,
          otherUserName: `用户 ${otherId}`,
          otherUserAvatar: '',
          lastMessage: msg.content,
          time: msg.createdAt,
          unreadCount: shouldBumpUnread ? 1 : 0
        })
      }
      this.conversations = list
      if (shouldBumpUnread) this.unreadTotal += 1
    },

    replacePendingMessage(msg: ChatMessageDTO, currentUserId: number): boolean {
      if (!msg.clientId || msg.senderId !== currentUserId || this.activeMessages.length === 0) return false
      const idx = this.activeMessages.findIndex(m => m.clientId === msg.clientId && m.pending)
      if (idx < 0) return false
      const updated = this.activeMessages.slice()
      updated[idx] = { ...msg, pending: false }
      this.activeMessages = updated
      this.upsertConversationFromMessage(msg, currentUserId)
      return true
    },

    appendIncomingMessage(msg: ChatMessageDTO, currentUserId: number): boolean {
      if (this.activeOtherUserId === null) return false
      const otherId = msg.senderId === currentUserId ? msg.receiverId : msg.senderId
      if (otherId !== this.activeOtherUserId) return false
      if (!this.activeMessages.some(m => m.id === msg.id)) {
        this.activeMessages = [...this.activeMessages, msg]
      }
      return msg.receiverId === currentUserId
    },

    markMessageRead(messageId: number) {
      const idx = this.activeMessages.findIndex(m => m.id === messageId)
      const old = idx >= 0 ? this.activeMessages[idx] : undefined
      if (!old || old.status === 2) return
      const updated = this.activeMessages.slice()
      updated[idx] = { ...old, status: 2 }
      this.activeMessages = updated
    },

    markMessagesRead(messageIds: number[]) {
      if (messageIds.length === 0) return
      const ids = new Set(messageIds)
      let touched = false
      const updated = this.activeMessages.map((message) => {
        if (ids.has(message.id) && message.status !== 2) {
          touched = true
          return { ...message, status: 2 }
        }
        return message
      })
      if (touched) this.activeMessages = updated
    }
  }
})
