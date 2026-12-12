import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { EXP_LOG_PAGE_SIZE, useExperienceLogs } from '../../app/composables/user/useExperienceLogs'
import type { SpringPage } from '../../app/services/http'
import type { GrowthExpLogVO } from '../../app/features/user/api/growth'

const api = vi.hoisted(() => ({ fetchExperienceLogs: vi.fn() }))
vi.mock('../../app/features/user/api/growth', () => api)
const session = { sessionKey: ref('A:1'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

function pageOf(label: string, pageNumber = 0): SpringPage<GrowthExpLogVO> {
  return {
    content: [{ description: label, changeExp: 5, createTime: '2026-12-08 09:00' }],
    totalElements: 25,
    totalPages: 3,
    number: pageNumber,
    size: EXP_LOG_PAGE_SIZE,
    first: pageNumber === 0,
    last: pageNumber === 2,
    empty: false
  }
}

function setup(initialActive = false) {
  let state!: ReturnType<typeof useExperienceLogs>
  const active = ref(initialActive)
  const wrapper = mount(defineComponent({
    setup() {
      state = useExperienceLogs(active)
      return () => null
    }
  }))
  return { state, wrapper, active }
}

describe('useExperienceLogs', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.isAuthenticated.value = true
    session.sessionKey.value = 'A:1'
    api.fetchExperienceLogs.mockReset()
  })

  it('loads lazily when switched to the logs tab and paginates across pages', async () => {
    api.fetchExperienceLogs
      .mockResolvedValueOnce(pageOf('page-1', 0))
      .mockResolvedValueOnce(pageOf('page-2', 1))

    const { state, active } = setup(false)
    await flushPromises()
    expect(api.fetchExperienceLogs).not.toHaveBeenCalled()

    active.value = true
    await flushPromises()
    expect(api.fetchExperienceLogs).toHaveBeenCalledWith({ page: 1, size: EXP_LOG_PAGE_SIZE }, expect.anything())
    expect(state.items.value[0]?.description).toBe('page-1')
    expect(state.totalPages.value).toBe(3)

    state.goToPage(2)
    await flushPromises()
    expect(api.fetchExperienceLogs).toHaveBeenLastCalledWith({ page: 2, size: EXP_LOG_PAGE_SIZE }, expect.anything())
    expect(state.current.value).toBe(2)
    expect(state.items.value[0]?.description).toBe('page-2')
  })

  it('clears cached logs and aborts in-flight requests on session change or unmount', async () => {
    const oldReq = deferred<SpringPage<GrowthExpLogVO>>()
    const newReq = deferred<SpringPage<GrowthExpLogVO>>()
    api.fetchExperienceLogs.mockReturnValueOnce(oldReq.promise).mockReturnValueOnce(newReq.promise)

    const { state, wrapper } = setup(true)
    const oldSignal = api.fetchExperienceLogs.mock.calls[0]![1].signal as AbortSignal

    session.sessionKey.value = 'B:2'
    expect(oldSignal.aborted).toBe(true)
    expect(state.items.value).toEqual([])
    await flushPromises()

    oldReq.resolve(pageOf('stale'))
    await flushPromises()
    expect(state.items.value).toEqual([])

    newReq.resolve(pageOf('fresh'))
    await flushPromises()
    expect(state.items.value[0]?.description).toBe('fresh')

    const unmountReq = deferred<SpringPage<GrowthExpLogVO>>()
    api.fetchExperienceLogs.mockReturnValueOnce(unmountReq.promise)
    const pendingLoad = state.loadPage(2)
    const unmountSignal = api.fetchExperienceLogs.mock.lastCall![1].signal as AbortSignal
    wrapper.unmount()
    expect(unmountSignal.aborted).toBe(true)
    unmountReq.resolve(pageOf('after-unmount'))
    await pendingLoad
  })
})
