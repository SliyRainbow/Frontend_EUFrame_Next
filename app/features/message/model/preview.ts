import type { ChatMessageDTO, ConversationDTO } from '../api/messages'

export type MessagePreviewTranslator = (key: string) => string

const DEFAULT_PREVIEW_LABELS: Record<string, string> = {
  'messages.recalledSelf': 'You recalled a message',
  'messages.recalledPeer': 'Message recalled',
  'messages.imagePlaceholder': '[Image]'
}

const KNOWN_IMAGE_PREFIXES = ['[图片]', '[Image]']

function defaultTranslate(key: string): string {
  return DEFAULT_PREVIEW_LABELS[key] ?? key
}

function isSelfSender(
  senderId: string | number | null | undefined,
  currentUserId: string | number | null | undefined
): boolean {
  if (senderId == null || currentUserId == null) return false
  const normalizedSender = String(senderId).trim()
  const normalizedCurrent = String(currentUserId).trim()
  return normalizedSender.length > 0 && normalizedSender === normalizedCurrent
}

export function isImageMessageType(type: string | number | null | undefined): boolean {
  if (type === 2) return true
  if (typeof type !== 'string') return false
  const normalized = type.trim().toUpperCase()
  return normalized === '2' || normalized === 'IMAGE'
}

function extractImageCaption(raw: string | null | undefined, currentTag: string): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  const prefixes = currentTag && !KNOWN_IMAGE_PREFIXES.includes(currentTag)
    ? [currentTag, ...KNOWN_IMAGE_PREFIXES]
    : KNOWN_IMAGE_PREFIXES
  for (const prefix of prefixes) {
    if (trimmed === prefix) return ''
    if (trimmed.startsWith(prefix)) {
      const rest = trimmed.slice(prefix.length)
      if (rest.length === 0 || /^\s/.test(rest)) {
        return rest.trim()
      }
    }
  }
  return trimmed
}

export function formatMessagePreview(
  message: Pick<ChatMessageDTO, 'content' | 'type' | 'mediaAssetId' | 'recalledAt' | 'senderId'>,
  currentUserId: string | number | null | undefined,
  t: MessagePreviewTranslator = defaultTranslate
): string {
  if (message.recalledAt) {
    return isSelfSender(message.senderId, currentUserId)
      ? t('messages.recalledSelf')
      : t('messages.recalledPeer')
  }
  if (message.mediaAssetId || isImageMessageType(message.type)) {
    const caption = (message.content ?? '').trim()
    const tag = t('messages.imagePlaceholder')
    return caption ? `${tag} ${caption}` : tag
  }
  return message.content ?? ''
}

export function formatConversationItemPreview(
  conversation: Pick<ConversationDTO, 'lastMessage' | 'lastMessageType' | 'lastMessageRecalled' | 'lastMessageSenderId'>,
  currentUserId: string | number | null | undefined,
  t: MessagePreviewTranslator = defaultTranslate
): string {
  if (conversation.lastMessageRecalled) {
    return isSelfSender(conversation.lastMessageSenderId, currentUserId)
      ? t('messages.recalledSelf')
      : t('messages.recalledPeer')
  }
  if (isImageMessageType(conversation.lastMessageType)) {
    const tag = t('messages.imagePlaceholder')
    const caption = extractImageCaption(conversation.lastMessage, tag)
    return caption ? `${tag} ${caption}` : tag
  }
  return conversation.lastMessage ?? ''
}
