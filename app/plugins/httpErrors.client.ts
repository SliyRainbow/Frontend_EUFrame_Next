/** 将 API 认证与权限异常分发至全局反馈提示与统一认证弹窗。 */
import { registerHttpErrorHook } from '../services/http'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useFeedback } from '../composables/ui/useFeedback'
import { dispatchHttpError } from '../services/httpErrorDispatch'

export default defineNuxtPlugin((nuxtApp) => {
  registerHttpErrorHook((error) => {
    nuxtApp.runWithContext(() => {
      const { invalidateSession, isAuthenticated } = useAuthSession()
      const { openAuthDialog } = useAuthDialog()
      const feedback = useFeedback()
      const i18n = (nuxtApp as { $i18n?: { t: (key: string) => string } }).$i18n
      const t = i18n?.t.bind(i18n) ?? ((key: string) => key)

      dispatchHttpError(error, { feedback, isAuthenticated, logout: invalidateSession, openAuthDialog, t })
    })
  })
})
