/**
 * 别人穿着的装扮：只在客户端取，一次至多 100 人；同一个人在几处出现只取一次，五分钟后再出现才重取；
 * 取不到当没穿。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import {
  APPEARANCE_BATCH_SIZE,
  APPEARANCE_TTL_MS,
  usePublicAppearances
} from '../../app/composables/decoration/usePublicAppearances'

const api = vi.hoisted(() => ({ fetchAppearances: vi.fn() }))
vi.mock('../../app/features/decoration/api/decoration', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/decoration/api/decoration')>()),
  ...api
}))

const FRAME = { avatarFrame: { itemId: '3', name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' }, title: null }

function mountWith(ids: () => string[]) {
  let exposed: ReturnType<typeof usePublicAppearances> | null = null
  const wrapper = mount(defineComponent({
    setup() {
      exposed = usePublicAppearances(ids)
      return () => h('div')
    }
  }))
  return { wrapper, appearances: () => exposed!.appearances.value }
}

describe('usePublicAppearances', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useState('decoration-public-appearances').value = {}
    api.fetchAppearances.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('splits a long page into batches the backend accepts', async () => {
    api.fetchAppearances.mockResolvedValue({})
    const ids = Array.from({ length: APPEARANCE_BATCH_SIZE + 1 }, (_, index) => `u${index}`)
    mountWith(() => ids)
    await flushPromises()

    expect(api.fetchAppearances.mock.calls.map(call => call[0].length)).toEqual([APPEARANCE_BATCH_SIZE, 1])
  })

  it('asks for each person once, shares the answer, and asks again once it is stale', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    api.fetchAppearances.mockResolvedValue({ u1: FRAME })
    const first = mountWith(() => ['u1', 'u2'])
    await flushPromises()
    const second = mountWith(() => ['u1'])
    await flushPromises()

    expect(api.fetchAppearances).toHaveBeenCalledTimes(1)
    expect(first.appearances()).toEqual({ u1: FRAME })
    expect(second.appearances()).toEqual({ u1: FRAME })

    vi.setSystemTime(Date.now() + APPEARANCE_TTL_MS + 1)
    mountWith(() => ['u1'])
    await flushPromises()
    expect(api.fetchAppearances).toHaveBeenCalledTimes(2)
  })

  it('follows the ids as the page grows', async () => {
    api.fetchAppearances.mockResolvedValue({})
    const ids = ref(['u1'])
    mountWith(() => ids.value)
    await flushPromises()
    ids.value = ['u1', 'u2']
    await nextTick()
    await flushPromises()

    expect(api.fetchAppearances.mock.calls.map(call => call[0])).toEqual([['u1'], ['u2']])
  })

  it('treats a failed fetch as wearing nothing and tries again later', async () => {
    api.fetchAppearances.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ u1: FRAME })
    const failed = mountWith(() => ['u1'])
    await flushPromises()
    expect(failed.appearances()).toEqual({})

    const retried = mountWith(() => ['u1'])
    await flushPromises()
    expect(retried.appearances()).toEqual({ u1: FRAME })
  })
})
