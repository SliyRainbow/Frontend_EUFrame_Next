<script setup lang="ts">
/**
 * 评论面板：支持发评论、回复、点赞、加载更多。
 *
 * 子评论（回复）在前端是嵌套树结构（comment.children）——后端 ResourceService.getCommentsPage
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
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { VideoCommentDTO } from '../../../services/content/video-detail'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'
import { safeUrl } from '../../../composables/ui/useSafeUrl'

const props = defineProps<{
  comments: VideoCommentDTO[]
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
const { openAuthDialog } = useAuthDialog()

const draft = ref('')
const errorMessage = ref('')

/** 当前正在回复的根评论 id；null 表示没在回复 */
const replyingToId = ref<string | null>(null)
const replyDraft = ref('')

const placeholder = computed(() => isAuthenticated.value
  ? t('video.detail.comments.placeholder')
  : t('video.detail.comments.placeholderGuest'))
const buttonDisabled = computed(() => Boolean(props.submitting) || draft.value.trim().length === 0)
const headerCount = computed(() => props.totalCount ?? props.comments.length)
const likingSet = computed(() => new Set(props.likingIds ?? []))

function submit() {
  errorMessage.value = ''
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  const text = draft.value.trim()
  if (!text) return
  emit('comment-submit', { content: text })
  draft.value = ''
}

function startReply(rootCommentId: string) {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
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

function handleLike(comment: VideoCommentDTO) {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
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

// 哨兵节点的 v-if 由 hasMore 控制——hasMore 切换时 ref 可能变 null/重新挂载，所以 watch
watch(sentinelRef, (el) => {
  if (el) setupObserver()
  else teardownObserver()
})

onBeforeUnmount(teardownObserver)
</script>

<template>
  <section data-testid="comment-panel" class="rounded-xl border border-slate-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div class="mb-5 flex items-center justify-between">
      <h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">
        {{ t('video.detail.comments.title') }}
        <span class="text-sm text-slate-400">{{ headerCount }}</span>
      </h2>
      <div class="flex gap-3 text-xs text-slate-400">
        <button type="button" class="font-semibold text-slate-700 dark:text-slate-200">{{ t('video.detail.comments.sortHot') }}</button>
        <button type="button">{{ t('video.detail.comments.sortLatest') }}</button>
      </div>
    </div>

    <!-- 主输入框 -->
    <div data-testid="comment-input-row" class="mb-6 flex gap-3">
      <div v-if="isAuthenticated && currentUser?.avatarUrl" data-testid="comment-input-avatar" class="size-11 shrink-0 overflow-hidden rounded-full">
        <img :src="currentUser.avatarUrl" :alt="currentUser.nickname" class="h-full w-full object-cover">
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
        class="min-w-0 flex-1 rounded-lg bg-slate-50 px-5 py-3 text-sm text-slate-700 outline-none ring-1 ring-transparent focus:ring-blue-200 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-blue-800"
        @keyup.enter="submit"
        @click="!isAuthenticated && openAuthDialog('login')"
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
        {{ submitting ? t('video.detail.comments.submitting') : t('video.detail.comments.submit') }}
      </button>
    </div>
    <p v-if="errorMessage" data-testid="comment-error" class="mb-4 text-sm text-red-500">{{ errorMessage }}</p>

    <!-- 空态 -->
    <div v-if="!comments.length" data-testid="comment-empty" class="rounded-lg bg-slate-50 px-5 py-8 text-center text-sm text-slate-400 dark:bg-slate-950 dark:text-slate-500">
      {{ t('video.detail.comments.empty') }}
    </div>

    <!-- 评论列表 -->
    <article v-for="comment in comments" :key="comment.id" class="flex gap-3 pb-4" data-testid="comment-item">
      <button
        type="button"
        class="size-11 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900"
        :aria-label="comment.author"
        @click="comment.userId && emit('view-user', comment.userId)"
      >
        <img v-if="comment.avatarUrl" data-testid="comment-avatar-image" class="size-11 rounded-full object-cover" :src="safeUrl(comment.avatarUrl)" :alt="comment.author">
        <div v-else data-testid="comment-avatar-fallback" class="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
          <UIcon name="i-lucide-user" class="size-5" />
        </div>
      </button>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-xs">
          <button
            type="button"
            class="font-bold text-slate-800 transition hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300"
            @click="comment.userId && emit('view-user', comment.userId)"
          >
            {{ comment.author }}
          </button>
          <span class="rounded bg-slate-100 px-1 text-[0.625rem] text-slate-400 dark:bg-slate-800">{{ t('video.detail.commentItem.levelBadge') }}</span>
        </div>
        <p class="mt-1 text-sm text-slate-700 dark:text-slate-200">{{ comment.content }}</p>
        <div class="mt-2 flex items-center gap-4 text-xs">
          <span class="text-slate-400">{{ comment.postedAt }}</span>
          <button
            type="button"
            data-testid="comment-like-button"
            :disabled="likingSet.has(comment.id)"
            :class="[
              'inline-flex items-center gap-1 transition disabled:opacity-60',
              comment.isLiked
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400'
            ]"
            @click="handleLike(comment)"
          >
            <UIcon name="i-lucide-thumbs-up" class="size-3.5" />
            <span>{{ comment.likes || t('video.detail.comments.like') }}</span>
          </button>
          <button
            type="button"
            data-testid="comment-reply-button"
            class="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
            @click="startReply(comment.id)"
          >
            {{ replyingToId === comment.id ? t('video.detail.comments.cancelReply') : t('video.detail.comments.reply') }}
          </button>
        </div>

        <!-- 内联回复输入框 -->
        <div v-if="replyingToId === comment.id" class="mt-2 flex gap-2">
          <input
            v-model="replyDraft"
            data-testid="comment-reply-input"
            type="text"
            :placeholder="t('video.detail.comments.replyPlaceholder', { user: comment.author })"
            class="min-w-0 flex-1 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700 outline-none ring-1 ring-transparent focus:ring-blue-200 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-blue-800"
            @keyup.enter="comment.userId && submitReply(comment.id, comment.userId)"
          >
          <button
            type="button"
            data-testid="comment-reply-submit"
            :disabled="!replyDraft.trim()"
            class="rounded-md bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
            @click="comment.userId && submitReply(comment.id, comment.userId)"
          >
            {{ t('video.detail.comments.submit') }}
          </button>
        </div>

        <!-- 子评论列表 -->
        <div v-if="comment.children?.length" class="mt-3 space-y-3 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
          <article v-for="child in comment.children" :key="child.id" class="flex gap-2" data-testid="comment-reply-item">
            <button
              type="button"
              class="size-8 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900"
              :aria-label="child.author"
              @click="child.userId && emit('view-user', child.userId)"
            >
              <img v-if="child.avatarUrl" class="size-8 rounded-full object-cover" :src="safeUrl(child.avatarUrl)" :alt="child.author">
              <div v-else class="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <UIcon name="i-lucide-user" class="size-4" />
              </div>
            </button>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300"
                  @click="child.userId && emit('view-user', child.userId)"
                >{{ child.author }}</button>
                <template v-if="child.replyToUser">
                  <span class="text-slate-400">{{ t('video.detail.comments.replyingTo') }}</span>
                  <button
                    type="button"
                    class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300"
                    @click="child.replyToUserId && emit('view-user', child.replyToUserId)"
                  >{{ child.replyToUser }}</button>
                </template>
              </div>
              <p class="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{{ child.content }}</p>
              <div class="mt-1 flex items-center gap-3 text-xs">
                <span class="text-slate-400">{{ child.postedAt }}</span>
                <button
                  type="button"
                  :disabled="likingSet.has(child.id)"
                  :class="[
                    'inline-flex items-center gap-1 transition disabled:opacity-60',
                    child.isLiked
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400'
                  ]"
                  @click="handleLike(child)"
                >
                  <UIcon name="i-lucide-thumbs-up" class="size-3" />
                  <span>{{ child.likes || t('video.detail.comments.like') }}</span>
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </article>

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
  </section>
</template>
