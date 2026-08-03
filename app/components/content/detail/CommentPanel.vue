<script setup lang="ts">
/**
 * 评论面板：支持发评论、回复、点赞、加载更多。
 *
 * 子评论（回复）在前端是嵌套树结构（comment.children）——后端 ArticleInteractionUseCase.getComments
 * 已经按"根评论分页 + 批量挂子评论"的方式返回，前端直接渲染就行。
 *
 * 交互：
 * - 主输入框：发根评论
 * - 评论项底部"回复"按钮：展开内联回复输入框，发送时带 parentId + replyToUserId
 * - 评论项点赞：toggle，乐观更新数字与高亮
 * - 底部"加载更多"按钮：触发父组件 loadMore，父组件拉下一页追加到 comments
 *
 * 数据从父组件 (video/[id].vue) 传入，所有副作用通过 emit 抛出——保持组件 dumb，
 * 业务编排（API 调用 + 错误处理）在页面层。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ArticleCommentView } from '../../../features/content/api/article-detail'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../../composables/auth/useAuthNavigation'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import CommentThreadItem from './CommentThreadItem.vue'

const props = defineProps<{
  comments: ArticleCommentView[]
  i18nPrefix?: string
  /** 总评论数（含未加载的子评论），用于头部展示。父组件从详情接口拿 */
  totalCount?: number
  /** 评论提交中（由父组件控制：调用后端期间禁用提交按钮） */
  submitting?: boolean
  /** 是否还有更多评论可加载 */
  hasMore?: boolean
  /** 加载更多请求进行中 */
  loadingMore?: boolean
  /** 评论点赞请求中的 commentId 集合，避免重复触发 */
  likingIds?: string[]
  allowCreation?: boolean
  /** 首屏评论加载中：显示评论骨架并隐藏输入、排序、空态与真实操作 */
  loading?: boolean
  /** 从用户主页等入口深链到某条评论；目标不在当前页时会自动请求后续分页。 */
  targetCommentId?: string
}>()

const emit = defineEmits<{
  (e: 'comment-submit', payload: { content: string; parentId?: string; replyToUserId?: string }): void
  (e: 'comment-like', payload: { commentId: string }): void
  (e: 'load-more'): void
  /** 点击评论作者头像 / 昵称：跳转到该用户的公开主页 */
  (e: 'view-user', userId: string | number): void
}>()

const { t } = useI18n()
const { isAuthenticated, currentUser } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()

const draft = ref('')
const errorMessage = ref('')

/** 当前正在回复的根评论 id；null 表示没在回复 */
const replyingToId = ref<string | null>(null)
const replyDraft = ref('')

const prefix = computed(() => props.i18nPrefix ?? 'video.detail')
const creationAllowed = computed(() => props.allowCreation !== false)
const placeholder = computed(() => !creationAllowed.value ? t(`${prefix.value}.comments.closed`) : isAuthenticated.value
  ? t(`${prefix.value}.comments.placeholder`)
  : t(`${prefix.value}.comments.placeholderGuest`))
const buttonDisabled = computed(() => !creationAllowed.value || Boolean(props.submitting) || draft.value.trim().length === 0)
const headerCount = computed(() => props.totalCount ?? props.comments.length)
const likingSet = computed(() => new Set(props.likingIds ?? []))
const currentUserAvatarUrl = computed(() => safeImageUrl(currentUser.value?.avatarUrl))
const targetCommentId = computed(() => (props.targetCommentId ?? '').trim())
const locatedTargetId = ref('')
const lastTargetLoadRequestKey = ref('')

function handleInputClick() {
  if (creationAllowed.value && !isAuthenticated.value) void goToAuthPage('login')
}

function submit() {
  if (!creationAllowed.value) return
  errorMessage.value = ''
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  const text = draft.value.trim()
  if (!text) return
  emit('comment-submit', { content: text })
  draft.value = ''
}

function startReply(rootCommentId: string) {
  if (!creationAllowed.value) return
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  // 切换：如果已经在回复同一个根评论 → 收起；否则切到新的根评论
  replyingToId.value = replyingToId.value === rootCommentId ? null : rootCommentId
  replyDraft.value = ''
}

function submitReply(rootCommentId: string, replyToUserId: string) {
  const text = replyDraft.value.trim()
  if (!text) return
  emit('comment-submit', {
    content: text,
    parentId: rootCommentId,
    replyToUserId
  })
  replyingToId.value = null
  replyDraft.value = ''
}

function handleLike(comment: ArticleCommentView) {
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  if (likingSet.value.has(comment.id)) return
  emit('comment-like', { commentId: comment.id })
}

/**
 * 滚到底自动加载——用 IntersectionObserver 监听底部哨兵节点，进入视口就 emit('load-more')。
 * 比"加载更多"按钮更顺滑（参考 B 站、Twitter）。
 *
 * 节流策略：observer 触发后一段时间内不再重复触发——`loadingMore` props 由父组件控制，
 * 在加载期间哨兵被父组件传入 hasMore=true 仍在视口里也不会重复 emit，因为 emit 后立刻
 * 设置本地 cooldown，cooldown 期间忽略后续 intersection 事件。
 *
 * 不在 SSR 期初始化（IntersectionObserver 浏览器才有），不在哨兵未挂载时初始化。
 */
const sentinelRef = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
let cooldown = false

function setupObserver() {
  if (typeof window === 'undefined') return
  if (!sentinelRef.value) return
  if (typeof IntersectionObserver === 'undefined') return
  observer?.disconnect()
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      if (cooldown) continue
      if (props.loadingMore) continue
      if (!props.hasMore) continue
      cooldown = true
      emit('load-more')
      // 800ms 内即便哨兵仍在视口也不重复触发——给父组件足够的时间设置 loadingMore=true
      setTimeout(() => { cooldown = false }, 800)
    }
  }, {
    // 提前 200px 触发，让用户感觉"无缝"，不必真滚到底
    rootMargin: '200px 0px'
  })
  observer.observe(sentinelRef.value)
}

function teardownObserver() {
  observer?.disconnect()
  observer = null
}

function findCommentById(comments: ArticleCommentView[], id: string): ArticleCommentView | undefined {
  for (const comment of comments) {
    if (comment.id === id) return comment
    const child = comment.children?.length ? findCommentById(comment.children, id) : undefined
    if (child) return child
  }
  return undefined
}

function commentTreeSignature(comments: ArticleCommentView[]): string {
  return comments
    .map(comment => comment.id + (comment.children?.length
      ? '[' + commentTreeSignature(comment.children) + ']'
      : ''))
    .join(',')
}

async function locateTargetComment() {
  const id = targetCommentId.value
  if (!id || props.loading || props.loadingMore) return
  if (!findCommentById(props.comments, id)) {
    const requestKey = id + ':' + commentTreeSignature(props.comments)
    if (props.hasMore && lastTargetLoadRequestKey.value !== requestKey) {
      lastTargetLoadRequestKey.value = requestKey
      emit('load-more')
    }
    return
  }
  if (locatedTargetId.value === id || typeof document === 'undefined') return
  await nextTick()
  const element = document.getElementById(`comment-${id}`)
  if (!element) return
  locatedTargetId.value = id
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
}

// 哨兵节点的 v-if 由 hasMore 控制——hasMore 切换时 ref 可能变 null/重新挂载，所以 watch
watch(sentinelRef, (el) => {
  if (el) setupObserver()
  else teardownObserver()
})

watch(creationAllowed, (allowed) => {
  if (allowed) return
  replyingToId.value = null
  replyDraft.value = ''
})

watch(targetCommentId, (id, previous) => {
  if (id === previous) return
  locatedTargetId.value = ''
  lastTargetLoadRequestKey.value = ''
})

watch(
  [targetCommentId, () => props.comments, () => props.loading, () => props.loadingMore, () => props.hasMore],
  () => { void locateTargetComment() },
  { immediate: true }
)

onBeforeUnmount(teardownObserver)
</script>

<template>
  <section data-testid="comment-panel" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div class="mb-5 flex items-center justify-between">
      <h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">
        {{ t(`${prefix}.comments.title`) }}
        <span class="text-sm text-slate-400">{{ headerCount }}</span>
      </h2>
      <div v-if="!loading" class="flex gap-3 text-xs text-slate-400">
        <button type="button" class="font-semibold text-slate-700 dark:text-slate-200">{{ t(`${prefix}.comments.sortHot`) }}</button>
        <button type="button">{{ t(`${prefix}.comments.sortLatest`) }}</button>
      </div>
    </div>

    <div v-if="loading" data-testid="comment-skeleton" class="space-y-5" aria-hidden="true">
      <div class="flex gap-3"><div class="size-11 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" /><div class="h-11 min-w-0 flex-1 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" /></div>
      <div v-for="n in 3" :key="n" class="flex gap-3"><div class="size-11 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" /><div class="min-w-0 flex-1 space-y-2"><div class="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div></div>
    </div>
    <template v-else>
    <p
      v-if="!creationAllowed"
      data-testid="comment-closed-status"
      role="status"
      class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200"
    >
      {{ t(`${prefix}.comments.closed`) }}
    </p>

    <!-- 主输入框 -->
    <div data-testid="comment-input-row" class="mb-6 flex gap-3">
      <div v-if="isAuthenticated && currentUserAvatarUrl" data-testid="comment-input-avatar" class="size-11 shrink-0 overflow-hidden rounded-full">
        <img :src="currentUserAvatarUrl" :alt="currentUser?.nickname" class="h-full w-full object-cover">
      </div>
      <div v-else data-testid="comment-input-avatar-fallback" class="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
        <UIcon name="i-lucide-user" class="size-5" />
      </div>
      <input
        v-model="draft"
        data-testid="comment-input"
        type="text"
        :placeholder="placeholder"
        :readonly="!isAuthenticated"
        :disabled="!creationAllowed"
        class="min-w-0 flex-1 rounded-lg bg-slate-50 px-5 py-3 text-sm text-slate-700 outline-none ring-1 ring-transparent focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-70 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-blue-800"
        @keyup.enter="submit"
        @click="handleInputClick"
      >
      <button
        data-testid="comment-submit"
        type="button"
        :disabled="buttonDisabled"
        class="rounded-lg px-6 text-sm font-semibold transition disabled:cursor-not-allowed"
        :class="isAuthenticated && !buttonDisabled
          ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-500'
          : 'bg-slate-200 text-slate-500 dark:bg-slate-800'"
        @click="submit"
      >
        {{ submitting ? t(`${prefix}.comments.submitting`) : t(`${prefix}.comments.submit`) }}
      </button>
    </div>
    <p v-if="errorMessage" data-testid="comment-error" class="mb-4 text-sm text-red-500">{{ errorMessage }}</p>

    <!-- 空态 -->
    <div v-if="!comments.length" data-testid="comment-empty" class="rounded-lg bg-slate-50 px-5 py-8 text-center text-sm text-slate-400 dark:bg-slate-950 dark:text-slate-500">
      {{ t(`${prefix}.comments.empty`) }}
    </div>

    <!-- 评论列表 -->
    <CommentThreadItem
      v-for="comment in comments"
      :key="comment.id"
      v-model:reply-draft="replyDraft"
      :comment="comment"
      :prefix="prefix"
      :target-comment-id="targetCommentId"
      :creation-allowed="creationAllowed"
      :liking-ids="likingIds ?? []"
      :replying-to-id="replyingToId"
      @view-user="emit('view-user', $event)"
      @like="handleLike"
      @reply-toggle="startReply"
      @reply-submit="submitReply"
    />
    <!-- 滚到底自动加载：哨兵节点进入视口触发 emit('load-more')，不需要用户点按钮。
         loadingMore 时显示加载中提示，给用户视觉反馈；hasMore 为 false 时整个区段隐藏。 -->
    <div
      v-if="hasMore"
      ref="sentinelRef"
      data-testid="comment-load-sentinel"
      class="mt-2 py-3 text-center text-xs text-slate-400"
      aria-hidden="true"
    >
      <span v-if="loadingMore" class="inline-flex items-center gap-1.5">
        <UIcon name="i-lucide-loader-2" class="size-3.5 animate-spin" />
        {{ t('common.loading') }}
      </span>
    </div>
    </template>


  </section>
</template>

