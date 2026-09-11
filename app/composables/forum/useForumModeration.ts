/**
 * 版主治理能力：当前用户管哪些版块 + 帖子/回复的治理动作。
 *
 * 权限范围（scope）跨页面共享（useState），登录后只拉一次：判权在后端，
 * 前端这份只用来决定要不要渲染治理入口，拉失败就当"没有权限"静默降级——
 * 普通用户占绝大多数，不该为一个隐藏入口弹错误。
 */
import { computed, onMounted, ref } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import {
  applyForBoardModerator,
  fetchModeratorScope,
  moderateAcceptReply,
  moderateDeleteReply,
  moderateHighlightReply,
  moderateTopic,
  type ForumModeratorScope,
  type ForumTopicModerationAction
} from '../../services/forum/moderation'
import type { ApiId } from '../../utils/id'

const EMPTY_SCOPE: ForumModeratorScope = { siteWide: false, boardSlugs: [] }

export function useForumModeration(options: { immediate?: boolean } = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { isAuthenticated } = useAuthSession()

  const scope = useState<ForumModeratorScope>('forum-moderator-scope', () => EMPTY_SCOPE)
  const loaded = useState<boolean>('forum-moderator-scope-loaded', () => false)
  const submitting = ref(false)

  async function load(force = false) {
    if (!isAuthenticated.value) {
      // 退出登录后残留的权限不能继续生效
      scope.value = EMPTY_SCOPE
      loaded.value = false
      return
    }
    if (loaded.value && !force) return
    try {
      scope.value = await fetchModeratorScope({ apiBase })
      loaded.value = true
    } catch {
      scope.value = EMPTY_SCOPE
    }
  }

  if (options.immediate) onMounted(() => { void load() })

  const siteWide = computed(() => scope.value.siteWide)
  /** 有任何治理权限（全站或至少一个版块），用于决定是否渲染入口容器 */
  const hasAnyAuthority = computed(() => scope.value.siteWide || scope.value.boardSlugs.length > 0)

  function canModerate(boardSlug: string | null | undefined): boolean {
    if (!isAuthenticated.value) return false
    if (scope.value.siteWide) return true
    return !!boardSlug && scope.value.boardSlugs.includes(boardSlug)
  }

  /**
   * 所有治理动作共用这一把互斥锁 + 「成功返回后端文案」的约定：
   * 治理是低频、逐条确认的操作，同一时刻只该有一个在飞。
   */
  async function run(call: () => Promise<string>): Promise<string | null> {
    if (submitting.value) return null
    submitting.value = true
    try {
      return await call()
    } finally {
      submitting.value = false
    }
  }

  function runTopicAction(topicId: ApiId, action: ForumTopicModerationAction) {
    return run(() => moderateTopic(topicId, action, { apiBase }))
  }

  function deleteReply(replyId: ApiId, reason?: string) {
    return run(() => moderateDeleteReply(replyId, reason, { apiBase }))
  }

  function highlightReply(replyId: ApiId, value: boolean) {
    return run(() => moderateHighlightReply(replyId, value, { apiBase }))
  }

  function acceptReply(topicId: ApiId, replyId: ApiId) {
    return run(() => moderateAcceptReply(topicId, replyId, { apiBase }))
  }

  /** 申请当版主：任何登录用户都能提交，与 canModerate 无关。 */
  function applyForModerator(boardSlug: string, reason?: string) {
    return run(() => applyForBoardModerator(boardSlug, reason, { apiBase }))
  }

  return {
    scope, siteWide, hasAnyAuthority, submitting, load, canModerate,
    runTopicAction, deleteReply, highlightReply, acceptReply, applyForModerator
  }
}
