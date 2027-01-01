import { createSSRApp, defineComponent, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import { useMessagesPage } from '../../app/composables/message/useMessagesPage'
import { MESSAGE_RECALL_WINDOW_MS, type ChatMessageDTO, type ConversationDTO } from '../../app/features/message/api/messages'

const api = vi.hoisted(() => ({ profile: vi.fn(), contact: vi.fn(), auth: {} as Record<string, unknown>, center: {} as Record<string, unknown> }))
vi.mock('../../app/features/commerce/api/shop', () => ({ fetchShopContact: api.contact }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: api.profile }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => api.auth }))
vi.mock('../../app/composables/message/useMessageCenter', () => ({ useMessageCenter: () => api.center }))

const sessionKey = ref('account-a')
const activeOtherUserId = ref<string | null>(null)
let state: ReturnType<typeof useMessagesPage>
const Harness = defineComponent({ setup() { state = useMessagesPage(); return () => null } })

beforeEach(() => {
  resetNuxtImportMocks()
  sessionKey.value = 'account-a'
  activeOtherUserId.value = null
  api.auth = { sessionKey, currentUser: ref({ id: '10' }), isAuthenticated: ref(true) }
  api.center = { activeOtherUserId, activeMessages: ref([]), conversations: ref([]), initializedUserId: ref('10'),
    closeConversation: vi.fn(() => { activeOtherUserId.value = null }), ensureReady: vi.fn(async () => {}),
    seedConversation: vi.fn(), sendMessage: vi.fn(), openConversation: vi.fn(async (id: string) => { activeOtherUserId.value = id }),
    reconcileVisibleConversation: vi.fn(async () => {}), recallMessage: vi.fn(async () => {}) }
  api.profile.mockReset()
  api.contact.mockReset()
  setMockRoute({ path: '/messages', query: { with: '42' } })
})

const support = {
  shop: { id: '11', displayName: '测试小铺', avatarUrl: null, summary: null },
  userId: '42', displayName: '店主', avatarUrl: null,
  product: { id: '101', title: '纪念立牌', coverUrl: null }
}

it('resolves shop support from the server and inserts product information only into an explicit draft', async () => {
  setMockRoute({ path: '/messages', query: { shop: '11', product: '101', with: '99' } })
  api.contact.mockResolvedValue(support)
  const wrapper = mount(Harness)
  await flushPromises()
  expect(api.contact).toHaveBeenCalledWith('11', '101', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  expect(api.center.seedConversation).toHaveBeenCalledWith('42', '店主', null)
  expect(activeOtherUserId.value).toBe('42')
  expect(state.shopContact.value).toEqual(support)
  expect(state.draft.value).toBe('')
  await state.selectConversation('42')
  expect(state.shopContact.value).toEqual(support)
  state.draft.value = '请问尺寸'
  state.insertShopProduct()
  expect(state.draft.value).toContain('请问尺寸')
  expect(state.draft.value).toContain('纪念立牌')
  expect(state.draft.value).toContain('/market/101')
  expect(api.center.sendMessage).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('resolves shop support with order context and inserts localized order reference into draft', async () => {
  const orderSupport = {
    shop: { id: '11', displayName: '测试小铺', avatarUrl: null, summary: null },
    userId: '42',
    displayName: '店主',
    avatarUrl: null,
    product: null,
    order: { id: '701', orderNo: 'EU20261001001', status: 'SHIPPED' as const, coverUrl: null, summaryTitle: '纪念立牌' }
  }
  setMockRoute({ path: '/messages', query: { shop: '11', order: '701' } })
  api.contact.mockResolvedValue(orderSupport)
  const wrapper = mount(Harness)
  await flushPromises()
  expect(api.contact).toHaveBeenCalledWith('11', null, expect.objectContaining({ orderId: '701', signal: expect.any(AbortSignal) }))
  expect(activeOtherUserId.value).toBe('42')
  expect(state.shopContact.value).toEqual(orderSupport)
  state.draft.value = '请问物流'
  state.insertShopOrder()
  expect(state.draft.value).toContain('请问物流')
  expect(state.draft.value).toContain('EU20261001001')
  expect(state.draft.value).toContain('纪念立牌')
  expect(api.center.sendMessage).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('rejects invalid order query parameter without calling fetchShopContact and preserves self-chat guard for order deep links', async () => {
  setMockRoute({ path: '/messages', query: { shop: '11', order: 'bad-order' } })
  const wrapper = mount(Harness)
  await flushPromises()
  expect(api.contact).not.toHaveBeenCalled()
  expect(state.contactError.value).toBeTruthy()

  api.contact.mockResolvedValue({ ...support, userId: '10', product: null, order: { id: '701', orderNo: 'EU20261001001', status: 'PAID', coverUrl: null, summaryTitle: null } })
  setMockRoute({ path: '/messages', query: { shop: '11', order: '701' } })
  await flushPromises()
  expect(api.contact).toHaveBeenCalledWith('11', null, expect.objectContaining({ orderId: '701' }))
  expect(api.center.openConversation).not.toHaveBeenCalled()
  expect(useRouter().replace).toHaveBeenCalledWith({ path: '/messages' })
  wrapper.unmount()
})

it.each(['session', 'conversation', 'unmount'] as const)('discards a delayed support contact after %s changes', async (change) => {
  setMockRoute({ query: { shop: '11', product: '101' } })
  let resolve!: (value: typeof support) => void
  api.contact.mockReturnValue(new Promise((done) => { resolve = done }))
  const wrapper = mount(Harness)
  await flushPromises()
  if (change === 'session') {
    setMockRoute({ query: {} })
    sessionKey.value = 'account-b'
  } else if (change === 'conversation') await state.selectConversation('99')
  else wrapper.unmount()
  resolve(support)
  await flushPromises()
  expect(api.center.seedConversation).not.toHaveBeenCalled()
  expect(state.shopContact.value).toBeNull()
  wrapper.unmount()
})

it('recovers a failed support lookup and opens the owner inbox without a self conversation', async () => {
  setMockRoute({ query: { shop: '11' } })
  api.contact.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue({ ...support, userId: '10' })
  const wrapper = mount(Harness)
  await flushPromises()
  expect(state.contactError.value).toBeTruthy()
  expect(state.contactPending.value).toBe(false)
  await state.retryContact()
  expect(state.contactError.value).toBeNull()
  expect(state.contactPending.value).toBe(false)
  expect(api.center.openConversation).not.toHaveBeenCalled()
  expect(useRouter().replace).toHaveBeenCalledWith({ path: '/messages' })
  wrapper.unmount()
})

it.each(['session', 'conversation', 'unmount'] as const)('discards delayed deep-link profile after %s changes', async (change) => {
  let finish!: (profile: { nickname: string, avatar: null }) => void
  api.profile.mockReturnValueOnce(new Promise((resolve) => { finish = resolve })).mockResolvedValue({ nickname: 'new', avatar: null })
  const wrapper = mount(Harness)
  await flushPromises()
  // Opening starts immediately before fetchUserProfile settles.
  expect(api.center.seedConversation).toHaveBeenCalledExactlyOnceWith('42', undefined, null)
  expect(api.center.openConversation).toHaveBeenCalledExactlyOnceWith('42')
  state.draft.value = 'private draft'
  if (change === 'session') {
    setMockRoute({ query: {} })
    sessionKey.value = 'account-b'
  } else if (change === 'conversation') await state.selectConversation('99')
  else wrapper.unmount()
  await nextTick()
  finish({ nickname: 'old', avatar: null })
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenCalledTimes(1)
  expect(api.center.seedConversation).not.toHaveBeenCalledWith('42', 'old', expect.anything(), expect.anything())
  expect(useRouter().replace).not.toHaveBeenCalled()
  if (change === 'session') expect(state.draft.value).toBe('')
  if (change === 'conversation') {
    expect(activeOtherUserId.value).toBe('99')
    expect(state.draft.value).toBe('')
  }
  wrapper.unmount()
})

it('opens only the newest deep link and tolerates its unavailable public profile', async () => {
  let finish!: (profile: { nickname: string, avatar: null }) => void
  api.profile.mockReturnValueOnce(new Promise((resolve) => { finish = resolve })).mockRejectedValueOnce(new Error('offline'))
  const wrapper = mount(Harness)
  await flushPromises()
  expect(api.center.openConversation).toHaveBeenCalledWith('42')
  setMockRoute({ query: { with: '99', name: 'New user' } })
  await flushPromises()
  finish({ nickname: 'old', avatar: null })
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenCalledWith('99', 'New user', null)
  expect(api.center.seedConversation).not.toHaveBeenCalledWith('42', 'old', expect.anything(), expect.anything())
  expect(activeOtherUserId.value).toBe('99')
  expect(useRouter().replace).toHaveBeenCalledExactlyOnceWith({ path: '/messages' })
  wrapper.unmount()
})

it('starts ensureReady, fetchUserProfile, and openConversation concurrently for ?with= and waits for profile before router.replace', async () => {
  let resolveReady!: () => void
  let resolveProfile!: (profile: { nickname: string, avatar: string }) => void
  let resolveOpen!: () => void
  api.center.ensureReady = vi.fn(() => new Promise<void>((resolve) => { resolveReady = resolve }))
  api.profile.mockReturnValueOnce(new Promise((resolve) => { resolveProfile = resolve }))
  api.center.openConversation = vi.fn((id: string) => {
    activeOtherUserId.value = id
    return new Promise<void>((resolve) => { resolveOpen = resolve })
  })
  setMockRoute({ path: '/messages', query: { with: '42', name: 'Query Alice' } })
  const wrapper = mount(Harness)
  await flushPromises()

  expect(api.center.ensureReady).toHaveBeenCalledTimes(1)
  expect(api.profile).toHaveBeenCalledTimes(1)
  expect(api.center.seedConversation).toHaveBeenCalledExactlyOnceWith('42', 'Query Alice', null)
  expect(api.center.openConversation).toHaveBeenCalledExactlyOnceWith('42')
  expect(useRouter().replace).not.toHaveBeenCalled()

  // Even after openConversation resolves, router.replace waits for fetchUserProfile so useRequestScope does not abort it.
  resolveOpen()
  await flushPromises()
  expect(useRouter().replace).not.toHaveBeenCalled()

  resolveProfile({ nickname: 'Real Alice', avatar: 'https://cdn.example/alice.png' })
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenLastCalledWith(
    '42',
    'Real Alice',
    'https://cdn.example/alice.png',
    { replacePlaceholder: true }
  )
  expect(useRouter().replace).toHaveBeenCalledExactlyOnceWith({ path: '/messages' })

  resolveReady()
  await flushPromises()
  wrapper.unmount()
})

it('awaits ensureReady before seeding ?with= when an account switch is in flight', async () => {
  let resolveReady!: () => void
  api.center.initializedUserId = ref('9')
  api.center.ensureReady = vi.fn(() => new Promise<void>((resolve) => { resolveReady = resolve }))
  api.profile.mockResolvedValueOnce({ nickname: 'Alice', avatar: null })
  setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })
  const wrapper = mount(Harness)
  await flushPromises()

  expect(api.center.ensureReady).toHaveBeenCalledTimes(1)
  expect(api.center.seedConversation).not.toHaveBeenCalled()
  expect(api.center.openConversation).not.toHaveBeenCalled()

  resolveReady()
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenCalledWith('42', 'Alice', null)
  expect(api.center.openConversation).toHaveBeenCalledExactlyOnceWith('42')
  wrapper.unmount()
})

it('overlaps ensureReady with fetchShopContact and starts openConversation before ensureReady settles for ?shop=', async () => {
  let resolveReady!: () => void
  let resolveContact!: (value: typeof support) => void
  api.center.ensureReady = vi.fn(() => new Promise<void>((resolve) => { resolveReady = resolve }))
  api.contact.mockReturnValueOnce(new Promise((resolve) => { resolveContact = resolve }))
  setMockRoute({ path: '/messages', query: { shop: '11', product: '101' } })
  const wrapper = mount(Harness)
  await flushPromises()

  // Wave 1: ensureReady starts alongside fetchShopContact.
  expect(api.center.ensureReady).toHaveBeenCalledTimes(1)
  expect(api.contact).toHaveBeenCalledTimes(1)
  expect(api.center.openConversation).not.toHaveBeenCalled()

  // Wave 2: once fetchShopContact resolves, openConversation starts immediately without waiting for ensureReady.
  resolveContact(support)
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenCalledExactlyOnceWith('42', '店主', null)
  expect(api.center.openConversation).toHaveBeenCalledExactlyOnceWith('42')
  expect(state.shopContact.value).toEqual(support)

  resolveReady()
  await flushPromises()
  wrapper.unmount()
})

it('completes ?with= in 1 simulated network wave (100 ms) and ?shop= in 2 waves (200 ms)', async () => {
  vi.useFakeTimers()
  try {
    const LATENCY_MS = 100
    const delay = <T>(value: T) => new Promise<T>(resolve => setTimeout(() => resolve(value), LATENCY_MS))

    // 1. ?with= deep link: ensureReady, fetchUserProfile, and openConversation run in wave 1.
    let withOpenDoneAt = -1
    const withStart = Date.now()
    api.center.ensureReady = vi.fn(() => delay(undefined))
    api.profile.mockImplementationOnce(() => delay({ nickname: 'Alice', avatar: null }))
    api.center.openConversation = vi.fn(async (id: string) => {
      activeOtherUserId.value = id
      await delay(undefined)
      withOpenDoneAt = Date.now() - withStart
    })
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })
    const withWrapper = mount(Harness)
    await vi.advanceTimersByTimeAsync(LATENCY_MS)
    await flushPromises()
    expect(withOpenDoneAt).toBe(LATENCY_MS)
    expect(useRouter().replace).toHaveBeenCalledWith({ path: '/messages' })
    withWrapper.unmount()

    // 2. ?shop= deep link: wave 1 = fetchShopContact + ensureReady, wave 2 = openConversation.
    let shopOpenDoneAt = -1
    const shopStart = Date.now()
    api.center.ensureReady = vi.fn(() => delay(undefined))
    api.contact.mockImplementationOnce(() => delay(support))
    api.center.openConversation = vi.fn(async (id: string) => {
      activeOtherUserId.value = id
      await delay(undefined)
      shopOpenDoneAt = Date.now() - shopStart
    })
    setMockRoute({ path: '/messages', query: { shop: '11', product: '101' } })
    const shopWrapper = mount(Harness)
    await vi.advanceTimersByTimeAsync(LATENCY_MS)
    await flushPromises()
    expect(shopOpenDoneAt).toBe(-1)
    expect(api.center.openConversation).toHaveBeenCalledWith('42')

    await vi.advanceTimersByTimeAsync(LATENCY_MS)
    await flushPromises()
    expect(shopOpenDoneAt).toBe(LATENCY_MS * 2)
    expect(state.shopContact.value).toEqual(support)
    shopWrapper.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('renders a signed-in deep link on the server without starting browser chat or profile requests', async () => {
  vi.stubGlobal('window', undefined)
  try {
    await renderToString(createSSRApp(Harness))
    await flushPromises()
    expect(api.center.ensureReady).not.toHaveBeenCalled()
    expect(api.profile).not.toHaveBeenCalled()
    expect(api.center.openConversation).not.toHaveBeenCalled()
    expect(useRouter().replace).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})

describe('recall expiry one-shot timer', () => {
  function makeConversation(otherUserId = '42'): ConversationDTO {
    return {
      otherUserId,
      otherUserName: 'Alice',
      otherUserAvatar: '',
      lastMessage: 'hi',
      time: '2026-05-16T10:00:00Z',
      unreadCount: 0
    }
  }

  function makeMessage(overrides: Partial<ChatMessageDTO> = {}): ChatMessageDTO {
    return {
      id: '500',
      senderId: '10',
      receiverId: '42',
      content: 'hello',
      type: 1,
      status: 1,
      createdAt: '2026-05-16T10:00:00Z',
      ...overrides
    }
  }

  function setDocumentVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: state
    })
  }

  it('triggers 0 timer wakeups over a 5-minute idle chat when no message is recallable', async () => {
    vi.useFakeTimers()
    const baseMs = Date.parse('2026-05-16T10:10:00Z')
    vi.setSystemTime(baseMs)
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const activeMessages = ref<ChatMessageDTO[]>([
      makeMessage({ id: '501', createdAt: new Date(baseMs - 300_000).toISOString() }),
      makeMessage({ id: '502', senderId: '42', receiverId: '10', createdAt: new Date(baseMs - 10_000).toISOString() })
    ])
    const conversations = ref<ConversationDTO[]>([makeConversation('42')])
    activeOtherUserId.value = '42'
    api.center.activeMessages = activeMessages
    api.center.conversations = conversations
    setMockRoute({ path: '/messages', query: { with: '42' } })
    const wrapper = mount(Harness)
    try {
      await flushPromises()
      setTimeoutSpy.mockClear()
      setIntervalSpy.mockClear()

      expect(state.isRecallable(activeMessages.value[0]!)).toBe(false)
      expect(state.isRecallable(activeMessages.value[1]!)).toBe(false)

      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      expect(setIntervalSpy).not.toHaveBeenCalled()
      expect(setTimeoutSpy).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      wrapper.unmount()
      setIntervalSpy.mockRestore()
      setTimeoutSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('schedules a single one-shot setTimeout per expiry boundary and chains to the next recallable message', async () => {
    vi.useFakeTimers()
    const baseMs = Date.parse('2026-05-16T10:01:00Z')
    vi.setSystemTime(baseMs)
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const firstMsg = makeMessage({ id: '601', createdAt: new Date(baseMs - 90_000).toISOString() })
    const secondMsg = makeMessage({ id: '602', createdAt: new Date(baseMs - 60_000).toISOString() })
    const activeMessages = ref<ChatMessageDTO[]>([firstMsg, secondMsg])
    const conversations = ref<ConversationDTO[]>([makeConversation('42')])
    activeOtherUserId.value = '42'
    api.center.activeMessages = activeMessages
    api.center.conversations = conversations
    setMockRoute({ path: '/messages', query: { with: '42' } })
    const wrapper = mount(Harness)
    try {
      await flushPromises()
      expect(state.isRecallable(firstMsg)).toBe(true)
      expect(state.isRecallable(secondMsg)).toBe(true)
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1)
      expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 30_001)

      // Exactly at 120s boundary is still recallable
      await vi.advanceTimersByTimeAsync(30_000)
      expect(state.isRecallable(firstMsg)).toBe(true)
      expect(state.isRecallable(secondMsg)).toBe(true)

      // 1ms past the boundary expires firstMsg and schedules the one-shot timer for secondMsg
      await vi.advanceTimersByTimeAsync(1)
      expect(state.isRecallable(firstMsg)).toBe(false)
      expect(state.isRecallable(secondMsg)).toBe(true)
      expect(setTimeoutSpy).toHaveBeenCalledTimes(2)
      expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 30_000)

      // Expire secondMsg -> no further timers scheduled
      await vi.advanceTimersByTimeAsync(30_000)
      expect(state.isRecallable(secondMsg)).toBe(false)
      expect(vi.getTimerCount()).toBe(0)

      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      expect(setTimeoutSpy).toHaveBeenCalledTimes(2)
    } finally {
      wrapper.unmount()
      setTimeoutSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('pauses the timer when hidden or on non-chat tabs and refreshes immediately on return', async () => {
    vi.useFakeTimers()
    const baseMs = Date.parse('2026-05-16T10:01:00Z')
    vi.setSystemTime(baseMs)
    const recentMsg = makeMessage({ id: '701', createdAt: new Date(baseMs - 100_000).toISOString() })
    const activeMessages = ref<ChatMessageDTO[]>([recentMsg])
    const conversations = ref<ConversationDTO[]>([makeConversation('42')])
    activeOtherUserId.value = '42'
    api.center.activeMessages = activeMessages
    api.center.conversations = conversations
    setMockRoute({ path: '/messages', query: { with: '42' } })
    const wrapper = mount(Harness)
    try {
      await flushPromises()
      expect(state.isRecallable(recentMsg)).toBe(true)
      expect(vi.getTimerCount()).toBe(1)

      // Switching away from chats tab cancels the timer
      state.activeTab.value = 'system'
      await nextTick()
      expect(vi.getTimerCount()).toBe(0)

      // Switching back to chats tab reschedules
      state.activeTab.value = 'chats'
      await nextTick()
      expect(vi.getTimerCount()).toBe(1)

      // Hiding the document cancels the timer
      setDocumentVisibility('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(vi.getTimerCount()).toBe(0)

      // Advance past expiry while hidden -> no timer wakes up
      await vi.advanceTimersByTimeAsync(30_000)
      expect(vi.getTimerCount()).toBe(0)

      // Returning to visible immediately refreshes nowMs and hides the expired recall action
      setDocumentVisibility('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(state.isRecallable(recentMsg)).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      setDocumentVisibility('visible')
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('clamps future-skewed timestamps, rejects post-expiry onRecallMessage clicks, and clears on unmount', async () => {
    vi.useFakeTimers()
    const baseMs = Date.parse('2026-05-16T10:00:00Z')
    vi.setSystemTime(baseMs)
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const skewedMsg = makeMessage({ id: '801', createdAt: new Date(baseMs + 180_000).toISOString() })
    const activeMessages = ref<ChatMessageDTO[]>([skewedMsg])
    const conversations = ref<ConversationDTO[]>([makeConversation('42')])
    activeOtherUserId.value = '42'
    api.center.activeMessages = activeMessages
    api.center.conversations = conversations
    setMockRoute({ path: '/messages', query: { with: '42' } })
    const wrapper = mount(Harness)
    try {
      await flushPromises()
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1)
      expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), MESSAGE_RECALL_WINDOW_MS + 1_000)

      // If wall clock jumps past expiry while tab is hidden (no timer running), onRecallMessage still rejects
      setDocumentVisibility('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      vi.setSystemTime(baseMs + 180_000 + MESSAGE_RECALL_WINDOW_MS + 5)
      await state.onRecallMessage(skewedMsg)
      expect(api.center.recallMessage).not.toHaveBeenCalled()
      expect(state.isRecallable(skewedMsg)).toBe(false)

      // Re-add a fresh recallable message, return to visible, and verify unmount clears pending timeout
      const freshMsg = makeMessage({ id: '802', createdAt: new Date(Date.now() - 10_000).toISOString() })
      activeMessages.value = [freshMsg]
      setDocumentVisibility('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(vi.getTimerCount()).toBe(1)

      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      setDocumentVisibility('visible')
      wrapper.unmount()
      setTimeoutSpy.mockRestore()
      vi.useRealTimers()
    }
  })
})
