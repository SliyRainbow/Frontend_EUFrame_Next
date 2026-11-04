import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useDanmakuWindow } from '../../app/composables/content/useDanmakuWindow'
import type { ApiResult } from '../../app/services/http'

describe('danmaku playback window', () => {
  it('loads bounded time intervals, ignores old episode results and cancels on unmount', async () => {
    const episode = ref('11')
    const requests: Array<{ url: string, signal?: AbortSignal, query: Record<string, unknown>, resolve: (value: ApiResult<unknown>) => void }> = []
    let window: ReturnType<typeof useDanmakuWindow>
    const view = mount(defineComponent({ setup() {
      window = useDanmakuWindow(episode, { fetcher: <T>(url: string, options) => new Promise<ApiResult<T>>(resolve => {
        requests.push({ url, signal: options?.signal, query: options?.query ?? {}, resolve: resolve as (value: ApiResult<unknown>) => void })
      }) })
      return () => null
    } }))
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]?.query).toMatchObject({ fromMs: 0, toMs: 150000 })
    episode.value = '12'
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[0]?.signal?.aborted).toBe(true)
    const response = (text: string) => ({ code: 200, data: { items: [{ text, time: 1, color: '#ffffff', mode: 0 }], hasMore: false, nextCursor: null } })
    requests[1]!.resolve(response('new'))
    requests[0]!.resolve(response('old'))
    await vi.waitFor(() => expect(window!.items.value[0]?.text).toBe('new'))
    void window!.seek(260)
    await vi.waitFor(() => expect(requests).toHaveLength(3))
    expect(requests[2]?.query).toMatchObject({ fromMs: 210000, toMs: 390000 })
    view.unmount()
    expect(requests[2]?.signal?.aborted).toBe(true)
    requests[2]!.resolve(response('late'))
    await Promise.resolve()
    expect(window!.items.value).toEqual([])
  })
})
