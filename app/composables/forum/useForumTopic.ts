/**
 * 论坛详情、楼层分页和互动状态。
 *
 * 首屏数据由 SSR 查询提供，本地互动使用覆盖状态；切换帖子时清理旧覆盖和在途结果。
 */
import { computed, onMounted, ref, watch, toValue, type MaybeRefOrGetter } from 'vue'
import { useAsyncData, useI18n, useRequestFetch, useRuntimeConfig } from '#imports'
import {
  acceptForumReply,
  createForumReply,
  deleteForumReply,
  deleteForumTopic,
  editForumReply,
  fetchForumReplies,
  fetchForumReplyChildren,
  fetchForumTopic,
  fetchRelatedForumTopics,
  setForumReplyReaction,
  setForumTopicFavorite,
  rateForumTopic,
  voteForumPoll,
  type ForumReply,
  type ForumReplyPage,
  type ForumReplySort,
  type ForumTopicDetail,
  type ForumTopicSummary
} from '../../features/forum/api/forum'
import { ApiError, type Fetcher } from '../../services/http'
import { resolveActionErrorMessage } from '../../utils/errorMessage'
import { isValidId } from '../../utils/id'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

interface TopicSnapshot {
  owner: string
  detail: ForumTopicDetail
  replyPage: ForumReplyPage
}

export type ForumReplySubmitResult
  = | { ok: true, reply: ForumReply }
    | { ok: false, error?: string, aborted?: boolean }

interface ReloadRepliesOptions {
  sort?: ForumReplySort
  authorOnly?: boolean
}

/** 「展开全部」每次续多少条楼中楼 */
const CHILD_PAGE_SIZE = 50

export function useForumTopic(topicId: MaybeRefOrGetter<string>) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const id = computed(() => toValue(topicId))
  const { sessionKey } = useAuthSession()
  const { t } = useI18n()
  const identity = computed(() => JSON.stringify([id.value, sessionKey.value]))
  const revision = ref(0)
  const viewIdentity = computed(() => `${identity.value}:${revision.value}`)
  const actions = useRequestScope(viewIdentity)
  const relatedRequests = useRequestScope(viewIdentity)
  const detailRequests = useRequestScope(viewIdentity)
  const replyRequests = useRequestScope(viewIdentity)
  const replySort = ref<ForumReplySort>('asc')
  const authorOnly = ref(false)
  const childRequests = useRequestScope(() => JSON.stringify([viewIdentity.value, replySort.value, authorOnly.value]))

  const { data, pending, error: loadError, refresh } = useAsyncData<TopicSnapshot | null>(
    computed(() => `forum-topic:${identity.value}`),
    async (_app, context: { signal: AbortSignal }) => {
      // 无效 id 由页面重定向兜底，这里不发请求
      if (!isValidId(id.value)) return null
      const owner = identity.value
      const target = id.value
      const options = { apiBase, fetcher: requestFetch, signal: context.signal }
      const [detail, replyPage] = await Promise.all([
        fetchForumTopic(target, options),
        fetchForumReplies(target, { sort: 'asc' }, options)
      ])
      return { owner, detail, replyPage }
    },
    { lazy: true, dedupe: 'cancel', default: () => null }
  )

  // ---------- 本地修订：互动结果覆盖快照对应部分 ----------
  const topicOverride = ref<ForumTopicDetail | null>(null)
  const replyOverride = ref<ForumReplyPage | null>(null)

  const snapshot = computed(() => data.value?.owner === identity.value ? data.value : null)
  const topic = computed(() => topicOverride.value ?? snapshot.value?.detail ?? null)
  const replyPage = computed(() => replyOverride.value ?? snapshot.value?.replyPage ?? null)
  const replies = computed(() => replyPage.value?.items ?? [])
  /** 版主标记的精彩回复；后端只在第一页下发，翻页时不会被冲掉（见 applyReplyPage）。 */
  const highlightedReplies = computed(() => replyPage.value?.highlighted ?? [])
  const hasMore = computed(() => replyPage.value?.hasMore ?? false)

  const related = ref<ForumTopicSummary[]>([])
  const relatedPending = ref(false)
  const repliesPending = ref(false)
  const repliesError = ref<string | null>(null)
  const loadMoreError = ref<string | null>(null)
  let failedReloadOptions: ReloadRepliesOptions | null = null
  const submitting = ref(false)
  /** 正在请求中的互斥互动动作；按 key 记录，避免评分时收藏按钮也进入 busy 态。 */
  const togglingAction = ref<'favorite' | 'poll' | 'score' | null>(null)
  const likingReplyIds = ref<string[]>([])
  /** 正在展开楼中楼的主楼 id；按楼记录，多个楼可以同时展开。 */
  const expandingReplyIds = ref<string[]>([])
  /** 正在保存编辑的回复 id 集合 */
  const editingReplyIds = ref<string[]>([])

  // 首屏快照更新（切换帖子 / 重试成功）时丢弃本地修订并复位楼层筛选。
  // 只在客户端触发；SSR 首帧全部走上面的派生 computed。
  // 切换帖子时 data 会先置空再填入新快照，相关推荐只在快照就绪后拉一次。
  watch([identity, data], () => {
    revision.value += 1
    topicOverride.value = null
    replyOverride.value = null
    replySort.value = 'asc'
    authorOnly.value = false
    related.value = []
    relatedPending.value = false
    repliesPending.value = false
    repliesError.value = null
    loadMoreError.value = null
    failedReloadOptions = null
    submitting.value = false
    togglingAction.value = null
    likingReplyIds.value = []
    expandingReplyIds.value = []
    editingReplyIds.value = []
  }, { flush: 'sync' })
  watch(snapshot, (value) => { if (value) void loadRelated() })

  onMounted(() => {
    if (snapshot.value) void loadRelated()
  })

  async function loadRelated() {
    if (!isValidId(id.value)) return
    const request = relatedRequests.begin(true)
    relatedPending.value = true
    try {
      const result = await fetchRelatedForumTopics(id.value, 5, { apiBase, signal: request.signal })
      if (request.current()) related.value = result
    } catch (failure) {
      // 相关帖子属于辅助内容，失败或取消时保留正文，不触发全局错误提示。
      if (failure instanceof ApiError) failure.silent = true
    } finally {
      if (request.current()) relatedPending.value = false
      request.finish()
    }
  }

  /** A successful write can update only the view that initiated it; cancellation never rolls it back. */
  async function scopedAction<T>(operation: (target: string, signal: AbortSignal) => Promise<T>, commit?: (result: T) => void, settle?: () => void) {
    const request = actions.begin()
    try {
      if (!request.current()) return null
      const result = await operation(id.value, request.signal)
      if (!request.current()) return null
      commit?.(result)
      return { value: result }
    } catch (failure) {
      if (!request.current()) {
        if (failure instanceof ApiError) failure.silent = true
        return null
      }
      throw failure
    } finally {
      if (request.current()) settle?.()
      request.finish()
    }
  }

  function patchTopic(patch: Partial<ForumTopicDetail>) {
    if (!topic.value) return
    topicOverride.value = { ...topic.value, ...patch }
  }

  function applyReplyPage(page: ForumReplyPage, replace: boolean) {
    // 续页时保留首页拿到的精彩回复：后端只在第一页下发，直接用 page.highlighted 会清空它
    replyOverride.value = replace
      ? page
      : { ...page, items: [...replies.value, ...page.items], highlighted: highlightedReplies.value }
  }

  /** 排序 / 只看楼主变化后从第一页重载楼层；请求成功前保留现有列表、排序与展开状态。 */
  async function reloadReplies(options?: ReloadRepliesOptions) {
    const nextSort = options?.sort ?? replySort.value
    const nextAuthorOnly = options?.authorOnly ?? authorOnly.value
    const request = replyRequests.begin(true)
    repliesError.value = null
    loadMoreError.value = null
    failedReloadOptions = null
    repliesPending.value = true
    try {
      const page = await fetchForumReplies(id.value, {
        sort: nextSort,
        authorOnly: nextAuthorOnly
      }, { apiBase, signal: request.signal })
      if (!request.current()) return
      replySort.value = nextSort
      authorOnly.value = nextAuthorOnly
      childRequests.invalidate()
      expandingReplyIds.value = []
      applyReplyPage(page, true)
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (!request.current()) return
      failedReloadOptions = { sort: nextSort, authorOnly: nextAuthorOnly }
      repliesError.value = resolveActionErrorMessage(failure, t, 'api.forum.fetchForumReplies')
    } finally {
      if (request.current()) repliesPending.value = false
      request.finish()
    }
  }

  /** 重试上次失败的楼层排序/筛选重载请求。 */
  async function retryReloadReplies() {
    return reloadReplies(failedReloadOptions ?? { sort: replySort.value, authorOnly: authorOnly.value })
  }

  async function loadMoreReplies() {
    const cursor = replyPage.value?.nextCursor
    if (!hasMore.value || !cursor || repliesPending.value) return
    const request = replyRequests.begin(true)
    loadMoreError.value = null
    repliesPending.value = true
    try {
      const page = await fetchForumReplies(id.value, {
        cursor,
        sort: replySort.value,
        authorOnly: authorOnly.value
      }, { apiBase, signal: request.signal })
      if (!request.current()) return
      applyReplyPage(page, false)
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (!request.current()) return
      loadMoreError.value = resolveActionErrorMessage(failure, t, 'api.forum.fetchForumReplies')
    } finally {
      if (request.current()) repliesPending.value = false
      request.finish()
    }
  }

  async function submitReply(content: string, parent?: { replyId: string, replyToUserId?: string }): Promise<ForumReplySubmitResult> {
    if (submitting.value) return { ok: false }
    submitting.value = true
    try {
      const result = await scopedAction((target, signal) => createForumReply(target, {
        content,
        parentReplyId: parent?.replyId,
        replyToUserId: parent?.replyToUserId
      }, { apiBase, signal }), (created) => {
        if (!authorOnly.value || created.author.id === topic.value?.author.id) insertReply(created, parent?.replyId)
        if (topic.value) patchTopic({ replyCount: topic.value.replyCount + 1 })
      }, () => { submitting.value = false })
      if (!result) return { ok: false, aborted: true }
      return { ok: true, reply: result.value }
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      return { ok: false, error: resolveActionErrorMessage(failure, t, 'api.forum.createForumReply') }
    }
  }

  /** 帖子加分 / 扣分；额度、自评这些规则都在后端，这里只负责把结果写回详情。 */
  async function rate(delta: 1 | -1) {
    if (!topic.value || togglingAction.value) return
    togglingAction.value = 'score'
    return scopedAction((target, signal) => rateForumTopic(target, delta, { apiBase, signal }),
      state => patchTopic({ scoreTotal: state.total, myScore: state.mine }), () => { togglingAction.value = null })
  }

  async function toggleFavorite() {
    if (!topic.value || togglingAction.value) return
    togglingAction.value = 'favorite'
    const active = !topic.value.favorited
    return scopedAction((target, signal) => setForumTopicFavorite(target, active, { apiBase, signal }),
      status => patchTopic({ favorited: status.active, favoriteCount: status.count }), () => { togglingAction.value = null })
  }

  async function accept(replyId: string) {
    return scopedAction((target, signal) => acceptForumReply(target, replyId, { apiBase, signal }), () => markAccepted(replyId))
  }

  /** 采纳的本地同步；版主代采纳走治理端点，结果同样落在这里。 */
  function markAccepted(replyId: string) {
    patchTopic({ solved: true, acceptedReplyId: replyId })
    patchReply(replyId, reply => ({ ...reply, accepted: true }))
  }

  async function votePoll(optionIds: string[]) {
    if (!topic.value?.poll || togglingAction.value) return
    togglingAction.value = 'poll'
    return scopedAction((target, signal) => voteForumPoll(target, optionIds, { apiBase, signal }),
      poll => patchTopic({ poll }), () => { togglingAction.value = null })
  }

  async function toggleReplyLike(replyId: string) {
    if (likingReplyIds.value.includes(replyId)) return
    const page = replyPage.value
    if (!page) return
    const floors = [...page.items, ...page.highlighted]
    const reply = floors.find(item => item.id === replyId) ?? floors.flatMap(item => item.children).find(item => item.id === replyId)
    if (!reply) return
    const active = !reply.liked
    likingReplyIds.value = [...likingReplyIds.value, replyId]
    return scopedAction((target, signal) => setForumReplyReaction(target, replyId, active, { apiBase, signal }),
      status => patchReply(replyId, reply => ({ ...reply, liked: status.active, likeCount: status.count })),
      () => { likingReplyIds.value = likingReplyIds.value.filter(item => item !== replyId) })
  }

  /** 把 patch 应用到楼层树里 id 匹配的那一条（主楼或楼中楼都走这条路径）。 */
  function mapReply(reply: ForumReply, replyId: string, patch: (target: ForumReply) => ForumReply): ForumReply {
    if (reply.id === replyId) return patch(reply)
    if (!reply.children.some(child => child.id === replyId)) return reply
    return { ...reply, children: reply.children.map(child => mapReply(child, replyId, patch)) }
  }

  /** 精彩回复是同一批数据的另一个切面，两处都要改，否则同一条回复会显示两种状态。 */
  function patchReply(replyId: string, patch: (target: ForumReply) => ForumReply) {
    const page = replyPage.value
    if (!page) return
    replyOverride.value = {
      ...page,
      items: page.items.map(floor => mapReply(floor, replyId, patch)),
      highlighted: page.highlighted.map(floor => mapReply(floor, replyId, patch))
    }
  }

  /** 展开某个主楼下剩余的楼中楼；可重复点，每次按 id 游标续一页。 */
  async function expandChildren(replyId: string) {
    if (expandingReplyIds.value.includes(replyId)) return
    const floor = replies.value.find(item => item.id === replyId)
    if (!floor || floor.children.length >= floor.childCount) return
    expandingReplyIds.value = [...expandingReplyIds.value, replyId]
    const request = childRequests.begin()
    try {
      const page = await fetchForumReplyChildren(id.value, replyId, {
        cursor: floor.children.at(-1)?.id,
        size: CHILD_PAGE_SIZE
      }, { apiBase, signal: request.signal })
      if (request.current()) patchReply(replyId, target => ({ ...target, children: [...target.children, ...page.items] }))
    } catch (failure) {
      if (failure instanceof ApiError && !request.current()) failure.silent = true
    } finally {
      if (request.current()) expandingReplyIds.value = expandingReplyIds.value.filter(item => item !== replyId)
      request.finish()
    }
  }

  /**
   * 版主切了精彩标记后同步本地状态：标记本身就地改，
   * 顶部那组精彩回复要重取——它是服务端按楼层挑出来的 Top N，前端算不出来。
   */
  async function syncReplyHighlight(replyId: string, highlighted: boolean) {
    patchReply(replyId, reply => ({ ...reply, highlighted }))
    const base = replyPage.value
    if (!base) return
    const request = childRequests.begin()
    try {
      const first = await fetchForumReplies(id.value, {
        sort: replySort.value,
        authorOnly: authorOnly.value
      }, { apiBase, signal: request.signal })
      if (!request.current() || replyPage.value !== base) return
      replyOverride.value = { ...base, highlighted: first.highlighted }
    } catch { /* 标记已生效，顶部那组下次进页面自然对齐 */ } finally { request.finish() }
  }

  /** 作者删除整帖（软删）；成功后由页面负责跳转回列表。 */
  async function deleteTopic() {
    return scopedAction((target, signal) => deleteForumTopic(target, { apiBase, signal }))
  }

  /** 作者删除回复：主楼级联其楼中楼，本地同步剔除并扣减回复数。 */
  async function deleteReply(replyId: string) {
    return scopedAction((target, signal) => deleteForumReply(target, replyId, { apiBase, signal }), () => removeReplyLocally(replyId))
  }

  /** 作者编辑自己的回复：同步更新主列表与精彩回复切面中的正文与编辑时间。 */
  async function editReply(replyId: string, content: string) {
    const trimmed = content.trim()
    if (!trimmed || editingReplyIds.value.includes(replyId)) return null
    editingReplyIds.value = [...editingReplyIds.value, replyId]
    return scopedAction(
      (target, signal) => editForumReply(target, replyId, trimmed, { apiBase, signal }),
      updated => patchReply(replyId, reply => ({
        ...reply,
        contentHtml: updated.contentHtml,
        editedAt: updated.editedAt ?? reply.editedAt
      })),
      () => { editingReplyIds.value = editingReplyIds.value.filter(item => item !== replyId) }
    )
  }

  /** 删除的本地同步；版主删他人回复走治理端点，结果同样落在这里。 */
  function removeReplyLocally(replyId: string) {
    const page = replyPage.value
    if (!page) return
    // 主楼被删时后端级联删掉它的楼中楼，回复数按整棵子树扣
    const floor = page.items.find(item => item.id === replyId)
    const child = page.items.some(item => item.children.some(one => one.id === replyId))
    const removed = floor ? 1 + floor.childCount : (child ? 1 : 0)
    replyOverride.value = {
      ...page,
      items: dropReply(page.items, replyId),
      highlighted: dropReply(page.highlighted, replyId)
    }
    if (topic.value && removed > 0) {
      patchTopic({ replyCount: Math.max(0, topic.value.replyCount - removed) })
    }
  }

  /** 从一层楼层列表里摘掉某条回复：主楼整条去掉，楼中楼从父楼的 children 里摘。 */
  function dropReply(list: ForumReply[], replyId: string): ForumReply[] {
    return list
      .filter(floor => floor.id !== replyId)
      .map(floor => floor.children.some(child => child.id === replyId)
        ? {
            ...floor,
            children: floor.children.filter(child => child.id !== replyId),
            childCount: Math.max(0, floor.childCount - 1)
          }
        : floor)
  }

  /** 回帖成功后"回复可见"门槛可能已解锁，重拉一次详情。 */
  async function refreshDetail() {
    const request = detailRequests.begin(true)
    try {
      const detail = await fetchForumTopic(id.value, { apiBase, signal: request.signal })
      if (request.current()) topicOverride.value = detail
    } catch { /* 保持现状 */ } finally { request.finish() }
  }

  function insertReply(created: ForumReply, parentReplyId?: string) {
    const page = replyPage.value ?? { items: [], highlighted: [], nextCursor: null, hasMore: false }
    if (!parentReplyId) {
      // 正序停在最后一页时把新主楼续到尾部；倒序时插到最前
      if (replySort.value === 'desc') replyOverride.value = { ...page, items: [created, ...page.items] }
      else if (!page.hasMore) replyOverride.value = { ...page, items: [...page.items, created] }
      return
    }
    // childCount 一起加一，否则"展开全部 N 条"会漏掉刚发的这条
    patchReply(parentReplyId, floor => ({
      ...floor,
      children: [...floor.children, created],
      childCount: floor.childCount + 1
    }))
  }

  const error = computed(() => {
    if (!loadError.value) return null
    return loadError.value instanceof Error ? loadError.value.message : t('api.forum.fetchForumTopic')
  })

  return {
    topic,
    replies,
    highlightedReplies,
    related: computed(() => related.value),
    relatedPending: computed(() => relatedPending.value),
    hasMore,
    pending,
    repliesPending: computed(() => repliesPending.value),
    repliesError: computed(() => repliesError.value),
    loadMoreError: computed(() => loadMoreError.value),
    submitting: computed(() => submitting.value),
    togglingAction: computed(() => togglingAction.value),
    likingReplyIds: computed(() => likingReplyIds.value),
    expandingReplyIds: computed(() => expandingReplyIds.value),
    editingReplyIds: computed(() => editingReplyIds.value),
    error,
    replySort: computed(() => replySort.value),
    authorOnly: computed(() => authorOnly.value),
    refresh,
    reloadReplies,
    retryReloadReplies,
    loadMoreReplies,
    expandChildren,
    submitReply,
    toggleFavorite,
    rate,
    toggleReplyLike,
    accept,
    markAccepted,
    syncReplyHighlight,
    votePoll,
    deleteTopic,
    deleteReply,
    editReply,
    removeReplyLocally,
    refreshDetail
  }
}
