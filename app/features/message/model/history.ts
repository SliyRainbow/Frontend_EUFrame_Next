import type { ChatMessageDTO } from '../api/messages'
import { isValidId } from '../../../utils/id'

/** Merge committed rows by database ID and correlate local sends by sender and client ID. */
export function mergeMessageHistory(history: ChatMessageDTO[], current: ChatMessageDTO[]): ChatMessageDTO[] {
  const persisted = new Map<string, ChatMessageDTO>()
  const confirmed = new Set<string>()
  for (const message of [...current, ...history]) {
    if (!isValidId(message.id)) continue
    const old = persisted.get(message.id)
    persisted.set(message.id, old?.status === 2 && message.status !== 2 ? { ...message, status: 2 } : message)
    if (message.clientId) confirmed.add(message.senderId + '/' + message.clientId)
  }
  const local = current.filter(m => !isValidId(m.id) && !confirmed.has(m.senderId + '/' + m.clientId))
  return [...Array.from(persisted.values()).sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1), ...local]
}
