/**
 * 关注操作：薄薄一层，主要负责"防重复点击 + 抛出统一错误"。
 *
 * 按意图设置（关注 / 取消关注），不翻转：调用方按按钮上显示的状态说要哪一种，
 * 页面上的状态稍有过时（在另一个标签页里取关过）也不会把「取消关注」变成重新关注。
 *
 * 关注列表（粉丝/关注）的加载放在调用组件里直接用 service，
 * 因为是一次性弹窗数据，不需要长期持有；不值得为此再造一个状态层。
 */
import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { setFollowing as setFollowingApi, type FollowResult } from '../../features/user/api/follow'
import { useAuthSession } from '../auth/useAuthSession'

export function useFollow() {
  const { t } = useI18n()
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const pending = ref(false)
  const error = ref<unknown>(null)

  async function setFollowing(id: number | string, follow: boolean): Promise<FollowResult> {
    if (pending.value) throw new Error(t('common.errors.requestInProgress'))
    // cookie 鉴权下 service 走浏览器 cookie，不传 token；
    // 这里仍提前判 isAuthenticated 是为了给 UI 友好提示（省一次 401 round-trip）
    if (!isAuthenticated.value) throw new Error(t('common.errors.notLoggedIn'))
    pending.value = true
    error.value = null
    try {
      return await setFollowingApi(id, follow, { apiBase })
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  return { pending, error, setFollowing }
}
