/**
 * 版主治理能力：当前用户管哪些版块 + 帖子/回复的治理动作。
 *
 * 权限范围（scope）跨页面共享（useState），登录后只拉一次：判权在后端，
 * 前端这份只用来决定要不要渲染治理入口，拉失败就当"没有权限"静默降级——
 * 普通用户占绝大多数，不该为一个隐藏入口弹错误。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  applyForBoardModerator,
  fetchModeratorScope,
  moderateAcceptReply,
  moderateDeleteReply,
  moderateHighlightReply,
  moderateTopic,
  type ForumModeratorScope,
  type ForumTopicModerationAction
} from '../../features/forum/api/forum-moderation'
import type { ApiId } from '../../utils/id'

const EMPTY_SCOPE: ForumModeratorScope = { siteWide: false, boardSlugs: [] }
interface ScopeLoad { controller: AbortController; promise: Promise<void> }
const activeLoads = new WeakMap<object, ScopeLoad>()

export function useForumModeration(options: { immediate?: boolean } = {}) {
  const app = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const actions = useRequestScope(sessionKey)

  const owner = useState<string>('forum-moderator-scope-owner', () => sessionKey.value)
  const scope = useState<ForumModeratorScope>('forum-moderator-scope', () => EMPTY_SCOPE)
  const loaded = useState<boolean>('forum-moderator-scope-loaded', () => false)
  const submitting = ref(false)

  function synchronizeOwner() {
    if (owner.value === sessionKey.value) return
    activeLoads.get(app)?.controller.abort()
    activeLoads.delete(app)
    owner.value = sessionKey.value
    scope.value = EMPTY_SCOPE
    loaded.value = false
  }
  synchronizeOwner()
  watch(sessionKey, () => {
    synchronizeOwner()
    submitting.value = false
    if (options.immediate) void load()
  }, { flush: 'sync' })

  async function load(force = false) {
    synchronizeOwner()
    if (!isAuthenticated.value) {
      // 退出登录后残留的权限不能继续生效
      scope.value = EMPTY_SCOPE
      loaded.value = false
      return
    }
    const existing = activeLoads.get(app)
    if (existing) return existing.promise
    if (loaded.value && !force) return
    const expected = sessionKey.value
    const request: ScopeLoad = { controller: new AbortController(), promise: Promise.resolve() }
    const current = () => expected === sessionKey.value && !request.controller.signal.aborted && activeLoads.get(app) === request
    activeLoads.set(app, request)
    request.promise = (async () => {
      try {
        const result = await fetchModeratorScope({ apiBase, signal: request.controller.signal })
        if (!current()) return
        scope.value = result
        loaded.value = true
      } catch {
        if (current()) { scope.value = EMPTY_SCOPE; loaded.value = false }
      } finally {
        if (activeLoads.get(app) === request) activeLoads.delete(app)
      }
    })()
    return request.promise
  }

  if (options.immediate) onMounted(() => { void load() })

  const siteWide = computed(() => isAuthenticated.value && scope.value.siteWide)
  /** 有任何治理权限（全站或至少一个版块），用于决定是否渲染入口容器 */
  const hasAnyAuthority = computed(() => isAuthenticated.value && (scope.value.siteWide || scope.value.boardSlugs.length > 0))

  function canModerate(boardSlug: string | null | undefined): boolean {
    if (!isAuthenticated.value) return false
    if (scope.value.siteWide) return true
    return !!boardSlug && scope.value.boardSlugs.includes(boardSlug)
  }

  /**
   * 所有治理动作共用这一把互斥锁 + 「成功返回后端文案」的约定：
   * 治理是低频、逐条确认的操作，同一时刻只该有一个在飞。
   */
  async function run(call: (signal: AbortSignal) => Promise<string>): Promise<string | null> {
    if (!isAuthenticated.value || submitting.value) return null
    const request = actions.begin()
    submitting.value = true
    try {
      const result = await call(request.signal)
      return request.current() ? result : null
    } catch (failure) {
      if (request.current()) throw failure
      return null
    } finally {
      if (request.current()) submitting.value = false
      request.finish()
    }
  }

  function runTopicAction(topicId: ApiId, action: ForumTopicModerationAction) {
    return run(signal => moderateTopic(topicId, action, { apiBase, signal }))
  }

  function deleteReply(replyId: ApiId, reason?: string) {
    return run(signal => moderateDeleteReply(replyId, reason, { apiBase, signal }))
  }

  function highlightReply(replyId: ApiId, value: boolean) {
    return run(signal => moderateHighlightReply(replyId, value, { apiBase, signal }))
  }

  function acceptReply(topicId: ApiId, replyId: ApiId) {
    return run(signal => moderateAcceptReply(topicId, replyId, { apiBase, signal }))
  }

  /** 申请当版主：任何登录用户都能提交，与 canModerate 无关。 */
  function applyForModerator(boardSlug: string, reason?: string) {
    return run(signal => applyForBoardModerator(boardSlug, reason, { apiBase, signal }))
  }

  return {
    scope, siteWide, hasAnyAuthority, submitting, load, canModerate,
    runTopicAction, deleteReply, highlightReply, acceptReply, applyForModerator
  }
}
