import { watch } from 'vue'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMessageCenter } from '../composables/messaging/useMessageCenter'
import { useCheckIn } from '../composables/user/useCheckIn'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../composables/commerce/useMerchantOrderSummary'
import { useMerchantAfterSaleSummary } from '../composables/commerce/useMerchantAfterSaleSummary'
import { useContentFeedInvalidation } from '../composables/content/useContentFeed'

/**
 * 用户业务的唯一认证生命周期入口。
 * 登录时并行启动消息中心和签到；登出/切换账号时先断开 socket，再重置各个 store。
 *
 * 商户身份也在这里清：它存在 useState 里跨页共享，不清的话换账号后新用户
 * 会看到上一个人的店铺，`/merchant` 守卫还会照常放行。这不是显示问题——
 * 守卫读的就是这份缓存。
 *
 * 作品列表的客户端缓存同理：内容随查看者的分级上限、个性化推荐而变，
 * 查看者一变（登录、登出、换账号）就全部作废，下次用到时按新身份重取。
 */
export default defineNuxtPlugin({
  name: 'user-business-lifecycle',
  enforce: 'post',
  setup() {
    const auth = useAuthSession()
    const messages = useMessageCenter()
    const checkIn = useCheckIn()
    const merchant = useMerchantWorkspace()
    const merchantOrders = useMerchantOrderSummary()
    const merchantAfterSales = useMerchantAfterSaleSummary()
    const invalidateContentFeeds = useContentFeedInvalidation()

    watch(
      () => auth.sessionKey.value,
      async (_key, previousKey, onCleanup) => {
        const userId = auth.currentUser.value?.id == null ? null : String(auth.currentUser.value.id)
        let active = true
        onCleanup(() => { active = false })
        // Real session/role changes include re-login to the same account. Ordinary profile
        // revalidation leaves sessionKey stable and must preserve this business state.
        if (previousKey !== undefined) invalidateContentFeeds()

        if (!userId) {
          messages.clearMessageCenter()
          checkIn.clearCalendar()
          merchant.reset()
          merchantOrders.reset()
          merchantAfterSales.reset()
          return
        }

        if (previousKey !== undefined) {
          await messages.disconnect()
          if (!active) return
          messages.clearMessageCenter()
          checkIn.clearCalendar()
          merchant.reset()
          merchantOrders.reset()
          merchantAfterSales.reset()
        }

        void messages.ensureReady()
        void checkIn.ensureReady()
      },
      { immediate: true }
    )
  }
})
