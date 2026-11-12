import { createSSRApp, defineComponent, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import { useMessagesPage } from '../../app/composables/messaging/useMessagesPage'

const api = vi.hoisted(() => ({ profile: vi.fn(), auth: {} as Record<string, unknown>, center: {} as Record<string, unknown> }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: api.profile }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => api.auth }))
vi.mock('../../app/composables/messaging/useMessageCenter', () => ({ useMessageCenter: () => api.center }))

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
    seedConversation: vi.fn(), openConversation: vi.fn(async (id: string) => { activeOtherUserId.value = id }) }
  api.profile.mockReset()
  setMockRoute({ path: '/messages', query: { with: '42' } })
})

it.each(['session', 'conversation', 'unmount'] as const)('discards delayed deep-link profile after %s changes', async (change) => {
  let finish!: (profile: { nickname: string; avatar: null }) => void
  api.profile.mockReturnValueOnce(new Promise(resolve => { finish = resolve })).mockResolvedValue({ nickname: 'new', avatar: null })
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
  let finish!: (profile: { nickname: string; avatar: null }) => void
  api.profile.mockReturnValueOnce(new Promise(resolve => { finish = resolve })).mockRejectedValueOnce(new Error('offline'))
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
