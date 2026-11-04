/** Route API authentication failures to the shared feedback and auth-page flow. */
import { registerHttpErrorHook } from '../services/http'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useAuthNavigation } from '../composables/auth/useAuthNavigation'
import { useFeedback } from '../composables/ui/useFeedback'
import { dispatchHttpError } from '../composables/ui/httpErrorDispatch'

export default defineNuxtPlugin((nuxtApp) => {
  registerHttpErrorHook((error) => {
    nuxtApp.runWithContext(() => {
      const { invalidateSession, isAuthenticated } = useAuthSession()
      const { goToAuthPage } = useAuthNavigation()
      const feedback = useFeedback()
      const i18n = (nuxtApp as { $i18n?: { t: (key: string) => string } }).$i18n
      const t = i18n?.t.bind(i18n) ?? ((key: string) => key)

      dispatchHttpError(error, { feedback, isAuthenticated, logout: invalidateSession, goToAuthPage, t })
    })
  })
})
