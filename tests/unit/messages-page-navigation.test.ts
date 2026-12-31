import { createSSRApp, defineComponent, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import { useMessagesPage } from '../../app/composables/message/useMessagesPage'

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
    seedConversation: vi.fn(), sendMessage: vi.fn(), openConversation: vi.fn(async (id: string) => { activeOtherUserId.value = id }) }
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
  state.draft.value = 'private draft'
  if (change === 'session') {
    setMockRoute({ query: {} })
    sessionKey.value = 'account-b'
  } else if (change === 'conversation') await state.selectConversation('99')
  else wrapper.unmount()
  await nextTick()
  finish({ nickname: 'old', avatar: null })
  await flushPromises()
  expect(api.center.seedConversation).not.toHaveBeenCalled()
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
  setMockRoute({ query: { with: '99', name: 'New user' } })
  await flushPromises()
  finish({ nickname: 'old', avatar: null })
  await flushPromises()
  expect(api.center.seedConversation).toHaveBeenCalledExactlyOnceWith('99', 'New user', null)
  expect(activeOtherUserId.value).toBe('99')
  expect(useRouter().replace).toHaveBeenCalledExactlyOnceWith({ path: '/messages' })
  wrapper.unmount()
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
