import { createPinia, setActivePinia } from 'pinia'
import { expect, it } from 'vitest'
import { useMessageCenterStore } from '../../app/stores/message-center'

it('applies a read receipt only to confirmed messages before its exact boundary', () => {
  setActivePinia(createPinia())
  const store = useMessageCenterStore()
  const base = { senderId: '7', receiverId: '42', content: 'hello', type: 1, status: 1, createdAt: '' }
  store.activeMessages = [
    { ...base, id: '9007199254740993' },
    { ...base, id: '9007199254740994' },
    { ...base, id: '9007199254740992', receiverId: '99' },
    { ...base, id: 'tmp-1', pending: true }
  ]
  store.markConversationReadThrough('42', '9007199254740993')
  expect(store.activeMessages.map(message => message.status)).toEqual([2, 1, 1, 1])
})
