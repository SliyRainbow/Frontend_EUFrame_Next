import type { ChatMessageDTO } from '../features/message/api/messages'
import type { MessageSocketClient } from '../features/message/realtime/socket'
import type { useMessageCenterStore } from '../stores/messageCenter'
import { createUuid } from '../utils/uuid'
import type { MessageCenterClientRuntime } from './messageCenter.client'

export interface PrivateMessageDeliveryMessages {
  noConversationSelected?: () => string
  notLoggedIn?: () => string
  disconnected?: () => string
  fallbackUserName?: (userId: string) => string
}

/** Keeps local messages available for an idempotent retry until their database IDs are known. */
export function privateMessageDelivery(
  store: ReturnType<typeof useMessageCenterStore>, runtime: MessageCenterClientRuntime,
  currentAccountId: () => string | null, getClient: () => MessageSocketClient | null,
  messages: PrivateMessageDeliveryMessages = {}
) {
  function sendMessage(content: string) {
    const otherId = store.activeOtherUserId
    if (otherId === null) throw new Error(messages.noConversationSelected?.() ?? '未选中会话')
    const trimmed = content.trim()
    if (!trimmed) return
    const myId = currentAccountId()
    if (!myId) throw new Error(messages.notLoggedIn?.() ?? '未登录，无法发送私信')

    if (!store.connected || !getClient()?.isConnected()) throw new Error(messages.disconnected?.() ?? '消息连接已断开')
    const clientId = createUuid()
    const placeholder: ChatMessageDTO = {
      id: 'tmp-' + clientId,
      senderId: myId,
      receiverId: otherId,
      content: trimmed,
      type: 1,
      status: 1,
      createdAt: new Date().toISOString(),
      clientId,
      pending: true
    }
    store.activeMessages = [...store.activeMessages, placeholder]
    store.upsertConversationFromMessage(placeholder, myId, true, messages.fallbackUserName)
    publishLocal(placeholder)
  }

  function clearSendTimer(clientId: string) {
    clearTimeout(runtime.sends.get(clientId))
    runtime.sends.delete(clientId)
  }

  function updateLocal(message: ChatMessageDTO) {
    runtime.localSends.set(message.clientId!, message)
    const index = store.activeMessages.findIndex(row => row.id === message.id)
    if (index >= 0) store.activeMessages.splice(index, 1, message)
  }

  function publishLocal(message: ChatMessageDTO) {
    const clientId = message.clientId!
    clearSendTimer(clientId)
    updateLocal({ ...message, pending: true, unconfirmed: false, status: 1 })
    runtime.sends.set(clientId, setTimeout(() => {
      runtime.sends.delete(clientId)
      updateLocal({ ...message, pending: false, unconfirmed: true })
    }, 15_000))
    try {
      getClient()!.sendMessage({ receiverId: message.receiverId, content: message.content, clientId })
    } catch (error) {
      clearSendTimer(clientId)
      updateLocal({ ...message, pending: false, status: -1, unconfirmed: false })
      throw error
    }
  }

  function retryMessage(message: ChatMessageDTO) {
    const local = message.clientId && runtime.localSends.get(message.clientId)
    if (!local || local.pending || local.receiverId !== store.activeOtherUserId || !store.connected) return
    try { publishLocal(local) } catch { /* The failed message remains available for another explicit retry. */ }
  }

  function confirm(clientId: string) {
    clearSendTimer(clientId)
    runtime.localSends.delete(clientId)
  }

  function reject(clientId: string | undefined, reason: string) {
    if (!clientId) return
    const local = runtime.localSends.get(clientId)
    if (!local) return
    clearSendTimer(clientId)
    runtime.localSends.delete(clientId)
    const rejected: ChatMessageDTO = {
      ...local,
      pending: false,
      unconfirmed: false,
      status: -1,
      errorMessage: reason
    }
    const index = store.activeMessages.findIndex(row => row.id === local.id || row.clientId === clientId)
    if (index >= 0) store.activeMessages.splice(index, 1, rejected)
  }

  return { sendMessage, retryMessage, confirm, reject }
}
