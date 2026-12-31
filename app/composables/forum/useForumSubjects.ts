import { computed, type Ref } from 'vue'
import { useAsyncData, useRequestFetch, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { fetchForumSubjects, fetchForumSubject } from '../../features/forum/api/subjects'
import { ApiError, type Fetcher } from '../../services/http'
import type { ForumSubject } from '../../features/forum/model/subject'

interface SubjectSnapshot {
  owner: string
  items: ForumSubject[]
  selected: ForumSubject | null
  unavailable: boolean
}

/** 发现与话题页元信息按会话隔离，SSR 仅转发当前请求的凭据。 */
export function useForumSubjects(selectedId: Ref<string | null>) {
  const { sessionKey } = useAuthSession()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const identity = computed(() => JSON.stringify([sessionKey.value, selectedId.value]))
  const { data, pending, error, refresh } = useAsyncData<SubjectSnapshot>(
    computed(() => `forum-subjects:${identity.value}`), async (_app, context) => {
      const owner = identity.value
      const selected = selectedId.value
      const options = { apiBase, fetcher, signal: context.signal }
      try {
        const [items, result] = await Promise.all([
          fetchForumSubjects('', options),
          selected
            ? fetchForumSubject(selected, options).catch((reason) => {
                if (reason instanceof ApiError && (reason.status === 404 || reason.status === 400)) {
                  reason.silent = true
                  return null
                }
                throw reason
              })
            : Promise.resolve(null)
        ])
        return { owner, items, selected: result, unavailable: Boolean(selected && !result) }
      } catch (reason) {
        if (reason instanceof ApiError) reason.silent = true
        throw reason
      }
    }, { lazy: true, dedupe: 'cancel', default: () => ({ owner: '', items: [], selected: null, unavailable: false }) }
  )
  const snapshot = computed(() => data.value?.owner === identity.value ? data.value : null)
  return {
    items: computed(() => snapshot.value?.items ?? []), selected: computed(() => snapshot.value?.selected ?? null),
    unavailable: computed(() => snapshot.value?.unavailable ?? false), loaded: computed(() => snapshot.value !== null), pending, error, refresh
  }
}
