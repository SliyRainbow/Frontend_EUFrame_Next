import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useWalletHistory } from '../../app/composables/user/useWalletHistory'
import type { SpringPage } from '../../app/services/http'
import type { WalletTransactionType, WalletTransactionVO } from '../../app/features/user/api/wallet'

const api = vi.hoisted(() => ({ fetchWalletHistory: vi.fn() }))
vi.mock('../../app/features/user/api/wallet', () => api)
const session = { sessionKey: ref('A:1'), isAuthenticated: ref(true), currentUser: ref<{ id: string } | null>({ id: '1' }) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
function page(userId: string, id: string): SpringPage<WalletTransactionVO> {
  return { content: [{ id, userId, type: 'BALANCE', amount: '99999999999999999.99', description: id, createTime: '' }],
    totalElements: 3, totalPages: 3, number: 0, size: 1, first: true, last: false, empty: false }
}
function setup() {
  let state!: ReturnType<typeof useWalletHistory>
  const tab = ref<WalletTransactionType>('BALANCE')
  const wrapper = mount(defineComponent({ setup() { state = useWalletHistory(tab); return () => null } }))
  return { state, wrapper, tab }
}

describe('wallet history view ownership', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.currentUser.value = { id: '1' }
    session.isAuthenticated.value = true
    session.sessionKey.value = 'A:1'
    api.fetchWalletHistory.mockReset()
  })

  it('clears on account change and ignores the old account response and finally', async () => {
    const old = deferred<SpringPage<WalletTransactionVO>>()
    const current = deferred<SpringPage<WalletTransactionVO>>()
    api.fetchWalletHistory.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const { state } = setup()
    const signal = api.fetchWalletHistory.mock.calls[0]![1].signal as AbortSignal
    session.currentUser.value = { id: '2' }
    session.sessionKey.value = 'B:2'
    expect(state.items.value).toEqual([])
    expect(signal.aborted).toBe(true)
    await flushPromises()
    old.resolve(page('1', 'old'))
    await flushPromises()
    expect(state.pending.value).toBe(true)
    expect(state.items.value).toEqual([])
    current.resolve(page('2', 'new'))
    await flushPromises()
    expect(state.items.value[0]?.id).toBe('new')
    expect(state.pending.value).toBe(false)
  })

  it('isolates same-user logout/login and prevents a late page from replacing a newer page', async () => {
    api.fetchWalletHistory.mockResolvedValueOnce(page('1', 'initial'))
    const { state } = setup()
    await flushPromises()
    session.isAuthenticated.value = false
    session.currentUser.value = null
    session.sessionKey.value = 'guest:2'
    expect(state.items.value).toEqual([])
    await flushPromises()
    const late = deferred<SpringPage<WalletTransactionVO>>()
    api.fetchWalletHistory.mockReturnValueOnce(late.promise).mockResolvedValueOnce(page('1', 'page-2'))
    session.currentUser.value = { id: '1' }
    session.isAuthenticated.value = true
    session.sessionKey.value = 'A:3'
    await flushPromises()
    await state.loadTab('BALANCE', 2)
    late.resolve(page('1', 'late-page-1'))
    await flushPromises()
    expect(state.currentState.value.current).toBe(2)
    expect(state.items.value[0]?.id).toBe('page-2')
  })

  it('loads tabs lazily, keeps amounts exact, rejects another owner and cancels on unmount', async () => {
    api.fetchWalletHistory.mockResolvedValueOnce(page('1', 'initial')).mockResolvedValueOnce(page('2', 'wrong-owner'))
    const { state, wrapper, tab } = setup()
    await flushPromises()
    expect(api.fetchWalletHistory).toHaveBeenCalledTimes(1)
    expect(state.items.value[0]?.amount).toBe('99999999999999999.99')
    tab.value = 'POINTS'
    await flushPromises()
    expect(state.items.value).toEqual([])
    expect(state.error.value).toBeInstanceOf(Error)
    const late = deferred<SpringPage<WalletTransactionVO>>()
    api.fetchWalletHistory.mockReturnValueOnce(late.promise)
    const loading = state.loadTab('POINTS')
    const signal = api.fetchWalletHistory.mock.lastCall![1].signal as AbortSignal
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
    late.resolve(page('1', 'late'))
    await loading
    expect(state.items.value).toEqual([])
  })
})
