/**
 * 版块目录：同一 Nuxt 应用及会话内共享；关注状态随账号变化重新读取。
 * 关注操作就地更新共享状态，版块卡/发帖表单都能即时反映。
 *
 * immediate: true 时：
 *   - SSR 期间 onServerPrefetch 预取，版块卡随首帧直出，不再客户端迟到插入；
 *   - 客户端路由跳转由 onMounted 兜底加载，loaded 标志保证水合后与重复调用幂等。
 * 默认 false，交互场景（发帖表单）按需自行调 load。
 * 服务端请求经 useRequestFetch 转发登录 cookie，保证 followed 关注状态正确。
 */
import { computed, onMounted, onServerPrefetch, watch } from 'vue'
import { useNuxtApp, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchForumBoards, setForumBoardFollowing, type ForumBoard } from '../../features/forum/api/forum'
import { ApiError, type Fetcher } from '../../services/http'

interface BoardLoad { controller: AbortController; promise: Promise<void> }
const activeLoads = new WeakMap<object, BoardLoad>()

export function useForumBoards(options: { immediate?: boolean } = {}) {
  const app = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const actions = useRequestScope(sessionKey)

  const owner = useState<string>('forum-boards-owner', () => sessionKey.value)
  const boards = useState<ForumBoard[]>('forum-boards', () => [])
  const loaded = useState<boolean>('forum-boards-loaded', () => false)
  const pending = useState<boolean>('forum-boards-pending', () => false)
  const following = useState<boolean>('forum-boards-following', () => false)
  /** 存 i18n key 而不是文案：共享状态会随 SSR payload 下发，本地化交给消费方。 */
  const errorKey = useState<string | null>('forum-boards-error-key', () => null)

  function synchronizeOwner() {
    if (owner.value === sessionKey.value) return
    activeLoads.get(app)?.controller.abort()
    activeLoads.delete(app)
    owner.value = sessionKey.value
    boards.value = []
    loaded.value = false
    pending.value = false
    following.value = false
    errorKey.value = null
  }
  synchronizeOwner()
  watch(sessionKey, () => {
    synchronizeOwner()
    if (options.immediate) void load()
  }, { flush: 'sync' })

  async function load(force = false) {
    synchronizeOwner()
    const existing = activeLoads.get(app)
    if (existing) return existing.promise
    if (loaded.value && !force) return
    const expected = sessionKey.value
    const request: BoardLoad = { controller: new AbortController(), promise: Promise.resolve() }
    const current = () => sessionKey.value === expected && !request.controller.signal.aborted && activeLoads.get(app) === request
    activeLoads.set(app, request)
    pending.value = true
    errorKey.value = null
    request.promise = (async () => {
      try {
        const result = await fetchForumBoards({ apiBase, fetcher: requestFetch, signal: request.controller.signal })
        if (!current()) return
        boards.value = result
        loaded.value = true
      } catch (err) {
        if (err instanceof ApiError) err.silent = true
        // 目录失败由页面统一展示；过期会话不得更新共享状态。
        if (current()) errorKey.value = (err as { messageKey?: string } | null)?.messageKey ?? 'api.forum.fetchForumBoards'
      } finally {
        if (activeLoads.get(app) === request) {
          activeLoads.delete(app)
          pending.value = false
        }
      }
    })()
    return request.promise
  }

  if (options.immediate) {
    onServerPrefetch(() => load())
    onMounted(() => { void load() })
  }

  /** 关注或取消关注一个版块：调用方按版块卡上显示的状态说要哪一种（见 setForumBoardFollowing） */
  async function setFollowing(slug: string, follow: boolean) {
    if (!isAuthenticated.value || following.value) return
    const request = actions.begin()
    const expected = sessionKey.value
    following.value = true
    try {
      const status = await setForumBoardFollowing(slug, follow, { apiBase, signal: request.signal })
      if (!request.current()) return
      boards.value = boards.value.map(board => board.slug === slug
        ? { ...board, followed: status.followed, followCount: status.count }
        : board)
      return status
    } catch (failure) {
      if (request.current()) throw failure
    } finally {
      if (owner.value === expected) following.value = false
      request.finish()
    }
  }

  function findBySlug(slug: string | null | undefined): ForumBoard | undefined {
    if (!slug) return undefined
    return boards.value.find(board => board.slug === slug)
  }

  return {
    boards: computed(() => boards.value),
    loaded: computed(() => loaded.value),
    pending: computed(() => pending.value),
    following: computed(() => following.value),
    errorKey: computed(() => errorKey.value),
    load,
    setFollowing,
    findBySlug
  }
}
