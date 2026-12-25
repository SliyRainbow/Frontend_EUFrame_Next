import { getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchForumSubjects } from '../../features/forum/api/subjects'
import type { ForumSubject } from '../../features/forum/model/subject'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'

/** 交互式话题搜索：输入防抖，关闭及账号变化立即取消，旧结果不能覆盖新的输入。 */
export function useForumSubjectSearch(query: Ref<string>, open: Ref<boolean>) {
  const { t } = useI18n()
  const { sessionKey } = useAuthSession()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const requests = useRequestScope(() => JSON.stringify([sessionKey.value, open.value, query.value]))
  const items = shallowRef<ForumSubject[]>([])
  const pending = ref(false)
  const error = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel() { clearTimeout(timer); timer = undefined }
  async function load() {
    cancel()
    if (!open.value) return
    const request = requests.begin(true)
    pending.value = true
    error.value = null
    try {
      const rows = await fetchForumSubjects(query.value, { apiBase, signal: request.signal })
      if (request.current()) items.value = rows
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) error.value = resolveErrorMessage(reason, t, 'forum.subject.loadFailed')
    } finally { if (request.current()) pending.value = false; request.finish() }
  }
  watch([query, open, sessionKey], () => {
    cancel()
    items.value = []
    error.value = null
    pending.value = open.value
    if (open.value) timer = setTimeout(() => { void load() }, query.value.trim() ? 250 : 0)
  }, { immediate: true, flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(cancel)
  return { items, pending, error, retry: load }
}
