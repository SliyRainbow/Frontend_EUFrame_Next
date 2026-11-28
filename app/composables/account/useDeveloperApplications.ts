import { onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { deleteApplication, listApplications, registerApplication, rotateApplicationSecret,
  type ApplicationCredential, type DeveloperApplication } from '../../features/developer/api/applications'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { resolveErrorMessage } from '../../utils/error-message'

export function useDeveloperApplications() {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const { sessionKey, isAuthenticated } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const applications = ref<DeveloperApplication[]>([])
  const credential = ref<ApplicationCredential | null>(null)
  const loading = ref(true)
  const saving = ref(false)
  const loadError = ref('')
  const saveError = ref('')

  async function load() {
    if (!isAuthenticated.value) return
    const request = reads.begin(true)
    loading.value = true
    loadError.value = ''
    try {
      const result = await listApplications({ apiBase, signal: request.signal })
      if (request.current()) applications.value = result
    } catch (error) {
      if (request.current()) loadError.value = resolveErrorMessage(error, t, 'developer.loadFailed')
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function save(action: { kind: 'register'; name: string } | { kind: 'rotate' | 'delete'; id: string }) {
    if (saving.value || !isAuthenticated.value) return false
    const request = writes.begin()
    const options = { apiBase, signal: request.signal }
    saving.value = true
    saveError.value = ''
    try {
      let issued: ApplicationCredential | null = null
      if (action.kind === 'register') issued = await registerApplication(action.name, options)
      else if (action.kind === 'rotate') issued = await rotateApplicationSecret(action.id, options)
      else await deleteApplication(action.id, options)
      if (!request.current()) return false
      credential.value = issued
      await load()
      return request.current()
    } catch (error) {
      if (request.current()) saveError.value = resolveErrorMessage(error, t, 'developer.saveFailed')
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    applications.value = []
    credential.value = null
    saving.value = false
    saveError.value = ''
    loadError.value = ''
    if (import.meta.client) void load()
  }, { flush: 'sync' })
  onMounted(load)
  return { applications, credential, loading, saving, loadError, saveError, load, save }
}
