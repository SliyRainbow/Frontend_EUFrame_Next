import { computed, getCurrentScope, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { recordArticleView } from '../../features/recommendation/api/viewHistory'
import { VIEW_DWELL_MS } from '../../features/recommendation/model/recommendation'

export interface ViewHistoryRecordingOptions {
  /** 这部作品正在播放：页面切到后台接着听（音乐）也算在看 */
  playing?: MaybeRefOrGetter<boolean>
}

/**
 * 详情页的浏览记录：登录用户实际看了 VIEW_DWELL_MS，才上报一次。
 *
 * - 「实际看了」指页面在前台，或者这部作品正在播放。点进来马上退出的不算；切到后台、又没在播的时间不计，
 *   回来接着计。这与主流平台「有效播放 / 有效阅读」同一口径，也免得一路点过去就把历史刷满。
 * - 一次访问只报一次，换了作品或换了登录的人才重新计时。
 * - 上报是后台行为，失败不打扰用户：请求本身声明了 silent，不弹全局提示；会话真失效时的登出照常。
 *   关了历史记录、作品看不到的，服务端自己不记。
 *
 * @param articleId 页面上正在展示的作品；还在加载、被分级拦下、加载失败时给 null，不计时
 */
export function useViewHistoryRecording(
  articleId: MaybeRefOrGetter<string | null | undefined>,
  options: ViewHistoryRecordingOptions = {}
): void {
  // 服务端渲染没有页面可见性，也不该替谁上报
  if (typeof document === 'undefined') return
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { currentUser } = useAuthSession()
  const pageVisible = ref(document.visibilityState === 'visible')
  const watching = computed(() => pageVisible.value || Boolean(toValue(options.playing)))

  let visit: { key: string, articleId: string } | null = null
  let reportedKey: string | null = null
  let watchedMs = 0
  let watchingSince: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function pause() {
    if (watchingSince === null) return
    watchedMs += Date.now() - watchingSince
    watchingSince = null
    clearTimeout(timer)
  }

  function resume() {
    if (!visit || watchingSince !== null || !watching.value) return
    watchingSince = Date.now()
    timer = setTimeout(report, Math.max(0, VIEW_DWELL_MS - watchedMs))
  }

  function report() {
    pause()
    if (!visit) return
    reportedKey = visit.key
    const reported = visit.articleId
    visit = null
    // 失败不提示已在请求上声明（silent），这里只是不让拒绝变成未处理的 Promise
    recordArticleView(reported, { apiBase }).catch(() => undefined)
  }

  watch(
    [() => toValue(articleId) || null, () => currentUser.value?.id ?? null],
    ([id, userId]) => {
      pause()
      visit = null
      watchedMs = 0
      if (!id || !userId) return
      const key = `${userId}:${id}`
      // 同一次访问里暂时看不到又回来（比如重新加载）：已经报过就不再报；换了一部才算新的访问
      if (key === reportedKey) return
      reportedKey = null
      visit = { key, articleId: id }
      resume()
    },
    { immediate: true }
  )
  watch(watching, active => active ? resume() : pause())

  const onVisibilityChange = () => { pageVisible.value = document.visibilityState === 'visible' }
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (getCurrentScope()) onScopeDispose(() => {
    pause()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })
}
