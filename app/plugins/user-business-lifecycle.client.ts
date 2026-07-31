import { watch } from 'vue'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMessageCenter } from '../composables/messaging/useMessageCenter'
import { useCheckIn } from '../composables/user/useCheckIn'

/**
 * 用户业务的唯一认证生命周期入口。
 * 登录时并行启动消息中心和签到；登出/切换账号时先断开 socket，再重置两个 store。
 */
export default defineNuxtPlugin({
  name: 'user-business-lifecycle',
  enforce: 'post',
  setup() {
    const auth = useAuthSession()
    const messages = useMessageCenter()
    const checkIn = useCheckIn()

    watch(
      () => auth.currentUser.value?.id == null ? null : String(auth.currentUser.value.id),
      async (userId, previousUserId, onCleanup) => {
        let active = true
        onCleanup(() => { active = false })

        if (!userId) {
          messages.clearMessageCenter()
          checkIn.clearCalendar()
          return
        }

        if (previousUserId && previousUserId !== userId) {
          await messages.disconnect()
          if (!active) return
          messages.clearMessageCenter()
          checkIn.clearCalendar()
        }

        void messages.ensureReady()
        void checkIn.ensureReady()
      },
      { immediate: true }
    )
  }
})
