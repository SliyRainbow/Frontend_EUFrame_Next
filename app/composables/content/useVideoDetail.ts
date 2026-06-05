import { computed, ref, watch, type Ref } from 'vue'
import {
  createEmptyVideoDetail,
  fetchVideoDetail,
  type FetchVideoDetailOptions,
  type VideoDetailDTO
} from '../../services/content/video-detail'

export interface UseVideoDetailOptions extends Omit<FetchVideoDetailOptions, 'fetcher'> {
  /** 自定义拉取函数，便于测试或在 mock 环境下替换网络层 */
  fetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoDetailDTO>
  /** 初始数据；不传则默认提供"空 detail"占位，避免 prototype 假数据混入真实页面 */
  initialDetail?: VideoDetailDTO
}

export function useVideoDetail(id: string | Ref<string>, options: UseVideoDetailOptions = {}) {
  const currentId = computed<string>(() => (typeof id === 'string' ? id : id.value))
  const fallback = options.initialDetail ?? createEmptyVideoDetail(currentId.value)
  const detail = ref<VideoDetailDTO>(fallback)
  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(false)
  const request = options.fetcher ?? fetchVideoDetail

  async function load(): Promise<void> {
    if (pending.value) return
    pending.value = true
    error.value = null
    try {
      const next = await request(currentId.value, {
        apiBase: options.apiBase,
        authToken: options.authToken
      })
      detail.value = next
      loaded.value = true
    } catch (err) {
      error.value = err
    } finally {
      pending.value = false
    }
  }

  watch(currentId, (nextId, prevId) => {
    if (nextId === prevId) return
    detail.value = options.initialDetail ?? createEmptyVideoDetail(nextId)
    loaded.value = false
    void load()
  })

  return {
    detail,
    pending,
    error,
    loaded,
    load
  }
}
