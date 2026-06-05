/**
 * 关注操作：薄薄一层，主要负责"防重复点击 + 抛出统一错误"。
 *
 * 关注列表（粉丝/关注）的加载放在调用组件里直接用 service，
 * 因为是一次性弹窗数据，不需要长期持有；不值得为此再造一个状态层。
 */
import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { toggleFollow as toggleFollowApi, type FollowToggleResult } from '../../services/user/follow'
import { useAuthSession } from '../auth/useAuthSession'

export function useFollow() {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const pending = ref(false)
  const error = ref<unknown>(null)

  async function toggle(id: number | string): Promise<FollowToggleResult> {
    if (pending.value) throw new Error('请求处理中')
    // cookie 鉴权下 service 走浏览器 cookie，不传 token；
    // 这里仍提前判 isAuthenticated 是为了给 UI 友好提示（省一次 401 round-trip）
    if (!isAuthenticated.value) throw new Error('未登录')
    pending.value = true
    error.value = null
    try {
      return await toggleFollowApi(id, { apiBase })
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  return { pending, error, toggle }
}
