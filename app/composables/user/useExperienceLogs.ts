import { computed, getCurrentScope, onMounted, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRuntimeConfig } from '#imports'
import { ApiError, type SpringPage } from '../../services/http'
import { fetchExperienceLogs, type GrowthExpLogVO } from '../../features/user/api/growth'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

/** 单页展示 10 条单行经验流水，与顶部双卡片及底栏内嵌分页器可在一屏内舒适浏览。 */
export const EXP_LOG_PAGE_SIZE = 10
/** 与后端 app.growth.experience-log-retention-days 默认保留窗口对齐。 */
export const EXP_LOG_RETENTION_DAYS = 30

/**
 * 按会话隔离、按需加载的近 30 天经验记录分页状态。
 * 首次切到「经验记录」标签时才拉取第 1 页；切换账号或退出登录时立即清空缓存并中止在途请求。
 */
export function useExperienceLogs(active: MaybeRefOrGetter<boolean> = true) {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const isActive = computed(() => toValue(active))
  const requests = useRequestScope(sessionKey)

  const pageData = ref<SpringPage<GrowthExpLogVO> | null>(null)
  const current = ref(1)
  const pending = ref(false)
  const error = ref<unknown>(null)
  let mounted = false

  function reset() {
    pageData.value = null
    current.value = 1
    pending.value = false
    error.value = null
  }

  async function loadPage(page = 1): Promise<boolean> {
    if (!isAuthenticated.value || !Number.isInteger(page) || page < 1) return false
    const request = requests.begin(true)
    if (!request.current()) return false
    if (current.value !== page) {
      pageData.value = null
    }
    current.value = page
    pending.value = true
    error.value = null
    try {
      const result = await fetchExperienceLogs({ page, size: EXP_LOG_PAGE_SIZE }, { apiBase, signal: request.signal })
      if (!request.current()) return false
      pageData.value = result
      return true
    } catch (err) {
      if (err instanceof ApiError) err.silent = true
      if (request.current()) error.value = err
      return false
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function ensureLoaded() {
    if (mounted && isActive.value && isAuthenticated.value && !pageData.value && !pending.value) {
      void loadPage(current.value)
    }
  }

  watch(sessionKey, reset, { flush: 'sync' })
  watch([sessionKey, isActive, isAuthenticated], ensureLoaded)
  onMounted(() => {
    mounted = true
    ensureLoaded()
  })
  if (getCurrentScope()) onScopeDispose(() => {
    mounted = false
  })

  return {
    pageData,
    current,
    items: computed(() => pageData.value?.content ?? []),
    totalPages: computed(() => pageData.value?.totalPages ?? 0),
    totalElements: computed(() => pageData.value?.totalElements ?? 0),
    pending,
    error,
    loadPage,
    reload: () => loadPage(current.value),
    goToPage: (page: number) => { void loadPage(page) }
  }
}
