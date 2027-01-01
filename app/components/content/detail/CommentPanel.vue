<script setup lang="ts">
/**
 * 评论及回复的展示、输入和分页面板。
 *
 * 列表与加载状态由父级提供，提交、点赞和回复通过事件交由页面协调。
 */
import { computed, defineAsyncComponent, nextTick, onScopeDispose, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import type { ArticleCommentView } from '../../../features/content/api/articleDetail'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'
import { useMentionDraft, type DraftMention } from '../../../composables/content/useMentionDraft'
import { useAutoGrowTextarea } from '../../../composables/ui/useAutoGrowTextarea'
import { useFileUpload } from '../../../composables/ui/useFileUpload'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'
import { ApiError } from '../../../services/http'
import { isAbortError } from '../../../utils/abortError'
import { resolveActionErrorMessage } from '../../../utils/errorMessage'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import { batchUploadSlots } from '../../../runtime/mediaUploadSlots.client'
import type { ArticleCommentSubmitPayload, CommentSubmitResult } from '../../../composables/content/useArticleComments'
import CommentThreadItem from './CommentThreadItem.vue'
import { usePublicAppearances } from '../../../composables/decoration/usePublicAppearances'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import FormErrorAlert from '../../ui/FormErrorAlert.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import SmileyPicker from '../../shared/SmileyPicker.vue'

const MentionPicker = defineAsyncComponent(() => import('../editor/MentionPicker.vue'))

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
  /** 论坛提问帖模式：根评论可被楼主采纳（文章评论不传） */
  acceptable?: boolean
  /** 当前排序 key；配合 sort-change 事件由父组件受控。不传时默认高亮第一个选项。 */
  sort?: string
  /** 排序选项（已翻译文案）；不传时默认 [最热, 最新]（key: hot / latest）。 */
  sortOptions?: Array<{ key: string, label: string }>
  /** 论坛模式：作者可删除自己的评论/回复（文章评论不传） */
  deletable?: boolean
  /** 论坛模式：登录用户可举报他人的评论/回复（文章评论不传） */
  reportable?: boolean
  /** 版主/管理员视角：删除按钮不再限于自己的评论（判权以后端为准） */
  moderating?: boolean
  /** 输入框可 @ 人。论坛回复区与文章评论区都开；聊天等纯文本场景不传 */
  mentionable?: boolean
  /**
   * 编辑框多行（Enter 换行、Ctrl/⌘+Enter 发送）并支持贴图与 ``` 代码块。
   * 论坛回复区与文章评论区都开——两边评论能力是对齐的，正文都按净化后的富文本存。
   */
  multiline?: boolean
  /** 帖子顶部的精彩回复（版主标记）。与 comments 是同一批数据的另一个切面 */
  highlightedComments?: ArticleCommentView[]
  /** 正在展开楼中楼的主楼 id 集合 */
  expandingIds?: string[]
  /** 作品作者视角：根评论可置顶/取消置顶（论坛回复不传） */
  pinnable?: boolean
  /** 评论/回复作者可内联编辑自己的内容 */
  editable?: boolean
  /** 正在置顶/取消置顶中的评论 id 集合 */
  pinningIds?: string[]
  /** 正在保存编辑中的评论 id 集合 */
  editingIds?: string[]
  /** 异步提交回调：仅在返回 `{ ok: true }` 后清空草稿/附件并关闭内联回复框 */
  onSubmitComment?: (payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>
  /** 回复列表重载失败提示：传入时在列表上方展示紧凑重试条并隐藏空态 */
  repliesError?: string | null
  /** 分页加载更多失败提示：传入时隐藏哨兵并在底部展示紧凑重试条 */
  loadMoreError?: string | null
}>()

/** 这一页露脸的所有作者（主楼、楼中楼、精彩回复），老站游客没有账号、不算。 */
const authorIds = computed(() => {
  const ids = new Set<string>()
  const collect = (list: ArticleCommentView[] | undefined) => {
    for (const comment of list ?? []) {
      if (comment.userId && !comment.authorGuest) ids.add(comment.userId)
      collect(comment.children)
    }
  }
  collect(props.comments)
  collect(props.highlightedComments)
  return [...ids]
})
const { appearances } = usePublicAppearances(authorIds)

const emit = defineEmits<{
  (e: 'comment-like', payload: { commentId: string }): void
  (e: 'load-more'): void
  /** 重试重载评论/回复列表 */
  (e: 'retry-replies'): void
  /** 重试分页加载更多 */
  (e: 'retry-load-more'): void
  /** 点击评论作者头像 / 昵称：跳转到该用户的公开主页 */
  (e: 'view-user', userId: string | number): void
  /** 论坛提问帖：楼主采纳某条根评论 */
  (e: 'comment-accept', payload: { commentId: string }): void
  /** 切换排序：父组件负责按新排序从第一页重新拉取 */
  (e: 'sort-change', sort: string): void
  /** 论坛模式：作者删除自己的评论/回复 */
  (e: 'comment-delete', payload: { commentId: string }): void
  /** 论坛模式：举报他人的评论/回复 */
  (e: 'comment-report', payload: { commentId: string }): void
  /** 论坛版主：切换"精彩回复"标记 */
  (e: 'comment-highlight', payload: { commentId: string, highlighted: boolean }): void
  /** 论坛：展开某条主楼下剩余的楼中楼 */
  (e: 'comment-expand-children', payload: { commentId: string }): void
  /** 作品作者：置顶或取消置顶根评论 */
  (e: 'comment-pin', payload: { commentId: string, pinned: boolean }): void
  /** 评论/回复作者：提交编辑后的正文 */
  (e: 'comment-edit', payload: { commentId: string, content: string }): void
}>()

const { t } = useI18n()
const { isAuthenticated, currentUser } = useAuthSession()
const { openAuthDialog } = useAuthDialog()

const draft = ref('')
const errorMessage = ref('')
const errorSequence = ref(0)
const commentErrorId = `comment-error-${useId().replaceAll(':', '')}`
const localSubmitting = ref(false)

function setErrorMessage(message: string) {
  errorMessage.value = message
  if (message.trim()) {
    errorSequence.value += 1
  }
}
/** 已上传待随本条评论一起发出的图片地址（仅 multiline 模式）。 */
const attachments = ref<string[]>([])

/** 当前正在回复的根评论 id；null 表示没在回复 */
const replyingToId = ref<string | null>(null)
const replyDraft = ref('')

// 主输入框与内联回复框各自维护 @ 名单：提交哪个就带哪个的名单，互不污染。
const mainMention = useMentionDraft(draft)
const replyMention = useMentionDraft(replyDraft)
const mentionPickerOpen = ref(false)
const mentionPickerMounted = ref(false)
const mentionButton = ref<HTMLButtonElement | null>(null)

watch(mentionPickerOpen, (open) => {
  if (open) mentionPickerMounted.value = true
}, { flush: 'sync' })

function pickMention(user: DraftMention) {
  mentionPickerOpen.value = false
  mainMention.insert(user)
}

const prefix = computed(() => props.i18nPrefix ?? 'video.detail')
const sortTabs = computed(() => props.sortOptions ?? [
  { key: 'hot', label: t(`${prefix.value}.comments.sortHot`) },
  { key: 'latest', label: t(`${prefix.value}.comments.sortLatest`) }
])
const activeSort = computed(() => props.sort ?? sortTabs.value[0]?.key)

function changeSort(key: string) {
  if (key === activeSort.value) return
  emit('sort-change', key)
}
const creationAllowed = computed(() => props.allowCreation !== false)
const placeholder = computed(() => !creationAllowed.value
  ? t(`${prefix.value}.comments.closed`)
  : isAuthenticated.value
    ? t(`${prefix.value}.comments.placeholder`)
    : t(`${prefix.value}.comments.placeholderGuest`))
// ---------- 贴图与代码块（仅论坛的多行编辑框） ----------

const { uploading, upload, accept: imageAccept } = useFileUpload()
const batchUploading = ref(false)
const isUploading = computed(() => uploading.value || batchUploading.value)
const feedback = useFeedback()
const fileInputRef = ref<HTMLInputElement | null>(null)
const { el: draftTextareaRef, resize: resizeDraft } = useAutoGrowTextarea(draft)
let disposed = false
onScopeDispose(() => {
  disposed = true
})

const isSubmitting = computed(() => Boolean(props.submitting) || localSubmitting.value)
const isBusy = computed(() => isSubmitting.value || isUploading.value)

// 只贴图不写字也是一条有效回复
const buttonDisabled = computed(() => !creationAllowed.value || isBusy.value
  || (draft.value.trim().length === 0 && attachments.value.length === 0))
const headerCount = computed(() => props.totalCount ?? props.comments.length)
const likingSet = computed(() => new Set(props.likingIds ?? []))
const failedInputAvatar = ref('')
const currentUserAvatarUrl = computed(() => {
  const safe = safeImageUrl(currentUser.value?.avatarUrl)
  return safe && failedInputAvatar.value !== safe ? safe : ''
})
const targetCommentId = computed(() => (props.targetCommentId ?? '').trim())
const locatedTargetId = ref('')
const lastTargetLoadRequestKey = ref('')

function handleInputClick() {
  if (creationAllowed.value && !isAuthenticated.value) void openAuthDialog('login')
}

function insertSmiley(code: string) {
  if (!creationAllowed.value || isSubmitting.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  draft.value += code
}

async function submit() {
  if (!creationAllowed.value || isBusy.value) return
  errorMessage.value = ''
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  const text = draft.value.trim()
  if (!text && !attachments.value.length) return
  if (!props.onSubmitComment) return
  localSubmitting.value = true
  try {
    const result = await props.onSubmitComment({
      content: text,
      mentions: [...mainMention.mentions.value],
      // 没贴图就不带这个字段：文章评论那条路径的载荷保持原样
      ...(attachments.value.length ? { images: [...attachments.value] } : {})
    })
    if (result.ok) {
      mainMention.reset()
      attachments.value = []
      errorMessage.value = ''
    } else if ('error' in result && result.error) {
      setErrorMessage(result.error)
    }
  } catch (error) {
    setErrorMessage(resolveActionErrorMessage(error, t, 'feedback.actions.commentFailed'))
  } finally {
    localSubmitting.value = false
  }
}

async function pickImages(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (!files.length || isUploading.value) return
  const results = Array.from<string | null>({ length: files.length }).fill(null)
  let aborted = false
  batchUploading.value = true
  try {
    await Promise.all(files.map((file, index) =>
      batchUploadSlots.run(async () => {
        if (disposed || aborted) return
        try {
          const url = await upload(file)
          if (disposed || aborted) return
          results[index] = url
        } catch (error) {
          if (isAbortError(error)) {
            aborted = true
            return
          }
          // 接口错误全局钩子已提示；格式、大小这类本地预检不经过钩子，要自己说
          if (!disposed && !(error instanceof ApiError)) feedback.error(error instanceof Error ? error : String(error))
        }
      })
    ))
    if (disposed || aborted) return
    const uploaded = results.filter((url): url is string => url !== null)
    if (uploaded.length) attachments.value = [...attachments.value, ...uploaded]
  } finally {
    if (!disposed) batchUploading.value = false
  }
}

/** 插入一对 ``` 围栏并把光标停在中间；提交时由 commentTextToHtml 转成 pre/code。 */
function insertCodeFence() {
  if (!creationAllowed.value || isSubmitting.value) return
  const node = draftTextareaRef.value
  const fence = '```\n\n```'
  if (!node) {
    draft.value += (draft.value.endsWith('\n') || !draft.value ? '' : '\n') + fence + '\n'
    return
  }
  const start = node.selectionStart ?? draft.value.length
  const prefixText = draft.value.slice(0, start)
  const lead = prefixText && !prefixText.endsWith('\n') ? '\n' : ''
  draft.value = prefixText + lead + fence + '\n' + draft.value.slice(node.selectionEnd ?? start)
  const caret = start + lead.length + 4
  void nextTick(() => {
    resizeDraft()
    node.focus()
    node.setSelectionRange(caret, caret)
  })
}

function startReply(rootCommentId: string) {
  if (!creationAllowed.value || isSubmitting.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  // 切换：如果已经在回复同一个根评论 → 收起；否则切到新的根评论
  replyingToId.value = replyingToId.value === rootCommentId ? null : rootCommentId
  replyMention.reset()
  errorMessage.value = ''
}

async function submitReply(rootCommentId: string, replyToUserId: string) {
  if (!creationAllowed.value || isBusy.value) return
  errorMessage.value = ''
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  const text = replyDraft.value.trim()
  if (!text) return
  if (!props.onSubmitComment) return
  localSubmitting.value = true
  try {
    const result = await props.onSubmitComment({
      content: text,
      parentId: rootCommentId,
      replyToUserId,
      mentions: [...replyMention.mentions.value]
    })
    if (result.ok) {
      replyingToId.value = null
      replyMention.reset()
      errorMessage.value = ''
    } else if ('error' in result && result.error) {
      setErrorMessage(result.error)
    }
  } catch (error) {
    setErrorMessage(resolveActionErrorMessage(error, t, 'feedback.actions.commentFailed'))
  } finally {
    localSubmitting.value = false
  }
}

function handleLike(comment: ArticleCommentView) {
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  if (likingSet.value.has(comment.id)) return
  emit('comment-like', { commentId: comment.id })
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
  const reduceMotion = prefersReducedMotion()
  element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
}

// 哨兵节点的 v-if 由 hasMore 控制——hasMore 切换时 ref 可能变 null/重新挂载，所以 watch
watch([draft, replyDraft, attachments], () => {
  if (errorMessage.value) errorMessage.value = ''
})

watch(isSubmitting, (active) => {
  if (active) mentionPickerOpen.value = false
})

watch(creationAllowed, (allowed) => {
  if (allowed) return
  replyingToId.value = null
  replyMention.reset()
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
</script>

<template>
  <section id="comments" data-testid="comment-panel" class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-6 dark:bg-slate-900">
    <div data-testid="comment-header" class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">
        {{ t(`${prefix}.comments.title`) }}
        <span class="text-sm text-slate-400">{{ headerCount }}</span>
      </h2>
      <div v-if="!loading" data-testid="comment-sort" class="comment-sort" role="group" :aria-label="t('common.commentSort')">
        <button
          v-for="tab in sortTabs"
          :key="tab.key"
          type="button"
          :data-testid="`comment-sort-${tab.key}`"
          :aria-pressed="tab.key === activeSort ? 'true' : 'false'"
          @click="changeSort(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <div v-if="loading" data-testid="comment-skeleton" class="space-y-5" aria-hidden="true">
      <div class="flex gap-3">
        <div class="size-11 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" /><div class="h-11 min-w-0 flex-1 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
      <div v-for="n in 3" :key="n" class="flex gap-3">
        <div class="size-11 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" /><div class="min-w-0 flex-1 space-y-2">
          <div class="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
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

      <!-- 主输入框：未登录且允许评论时渲染全局统一的禁用引导条；已登录或全局关闭时渲染标准编辑框 -->
      <div
        data-testid="comment-input-row"
        class="mb-6 flex gap-3"
        :class="{ 'items-center': !isAuthenticated && creationAllowed }"
      >
        <div v-if="isAuthenticated && currentUserAvatarUrl" data-testid="comment-input-avatar" class="size-11 shrink-0 overflow-hidden rounded-full">
          <img v-image-failure="src => { failedInputAvatar = src }" loading="lazy" decoding="async" :src="currentUserAvatarUrl" :alt="currentUser?.nickname" class="h-full w-full object-cover">
        </div>
        <div v-else data-testid="comment-input-avatar-fallback" class="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
          <UIcon name="i-lucide-user" class="size-5" />
        </div>

        <div
          v-if="!isAuthenticated && creationAllowed"
          data-testid="comment-guest-prompt"
          class="comment-guest-bar min-w-0 flex-1"
        >
          <span>{{ t('common.commentEditor.guestPrefix') }}</span>
          <button
            type="button"
            data-testid="comment-guest-login"
            class="comment-guest-login"
            @click="openAuthDialog('login')"
          >
            {{ t('common.commentEditor.guestLogin') }}
          </button>
          <span>{{ t('common.commentEditor.guestSuffix') }}</span>
        </div>

        <div
          v-else
          data-testid="comment-composer"
          :class="[
            'min-w-0 flex-1 rounded-xl border transition-colors',
            creationAllowed
              ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950'
              : 'border-slate-200 bg-slate-50 opacity-70 dark:border-slate-800 dark:bg-slate-900'
          ]"
        >
          <!-- 多行模式下 Enter 是换行，发送走 Ctrl/⌘+Enter；单行模式保持 Enter 直接发送 -->
          <textarea
            v-if="multiline"
            ref="draftTextareaRef"
            v-model="draft"
            data-testid="comment-input"
            rows="1"
            :aria-label="placeholder"
            :placeholder="placeholder"
            :readonly="!isAuthenticated"
            :disabled="!creationAllowed || isSubmitting"
            class="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm leading-relaxed text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed dark:text-slate-100"
            @keydown.enter.ctrl.exact.prevent="!isBusy && submit()"
            @keydown.enter.meta.exact.prevent="!isBusy && submit()"
            @click="handleInputClick"
          />
          <input
            v-else
            v-model="draft"
            data-testid="comment-input"
            type="text"
            :aria-label="placeholder"
            :placeholder="placeholder"
            :readonly="!isAuthenticated"
            :disabled="!creationAllowed || isSubmitting"
            class="w-full bg-transparent px-4 pt-3 pb-2 text-sm text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed dark:text-slate-100"
            @keyup.enter="!isBusy && submit()"
            @click="handleInputClick"
          >

          <!-- 待发送的贴图：缩略图 + 移除，发出后由 commentTextToHtml 拼成 <img loading="lazy" decoding="async"> 块 -->
          <ul v-if="attachments.length" data-testid="comment-attachments" class="flex flex-wrap gap-2 px-4 pt-2 pb-1">
            <li v-for="url in attachments" :key="url" class="relative">
              <img loading="lazy" decoding="async" :src="url" alt="" class="size-16 rounded-lg object-cover">
              <IconButton
                data-testid="comment-attachment-remove"
                size="compact"
                variant="overlay"
                :disabled="isSubmitting"
                :label="t('common.commentEditor.removeImage')"
                class="absolute -right-1.5 -top-1.5"
                @click="attachments = attachments.filter(item => item !== url)"
              >
                <UIcon name="i-lucide-x" class="size-3" aria-hidden="true" />
              </IconButton>
            </li>
          </ul>

          <div class="flex items-center gap-1 px-2.5 pb-2">
            <SmileyPicker v-if="creationAllowed" :disabled="!creationAllowed || isSubmitting" @select="insertSmiley" />
            <!-- 贴图与代码块跟着 multiline 走：论坛回复与文章评论都开，两边能力一致 -->
            <template v-if="multiline && isAuthenticated">
              <button
                type="button"
                data-testid="comment-attach-image"
                :disabled="!creationAllowed || isUploading || isSubmitting"
                :title="t('common.commentEditor.attachImage')"
                :aria-label="t('common.commentEditor.attachImage')"
                class="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-slate-800"
                @click="fileInputRef?.click()"
              >
                <UIcon :name="isUploading ? 'i-lucide-loader-2' : 'i-lucide-image'" :class="['size-5', isUploading && 'animate-spin']" />
              </button>
              <input
                ref="fileInputRef"
                type="file"
                :accept="imageAccept"
                multiple
                class="hidden"
                @change="pickImages"
              >
              <button
                type="button"
                data-testid="comment-insert-code"
                :disabled="!creationAllowed || isSubmitting"
                :title="t('common.commentEditor.insertCode')"
                :aria-label="t('common.commentEditor.insertCode')"
                class="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-slate-800"
                @click="insertCodeFence"
              >
                <UIcon name="i-lucide-code" class="size-5" />
              </button>
            </template>
            <!-- 与举报按钮同一套口径：未登录不显示，别让人点开选完人才发现要先登录 -->
            <template v-if="mentionable && isAuthenticated">
              <button
                ref="mentionButton"
                type="button"
                data-testid="comment-mention"
                :disabled="!creationAllowed || isSubmitting"
                :title="t('creator.editor.richText.mention')"
                :aria-label="t('creator.editor.richText.mention')"
                :aria-expanded="mentionPickerOpen"
                class="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-slate-800"
                @click="!isSubmitting && (mentionPickerOpen = !mentionPickerOpen)"
              >
                <UIcon name="i-lucide-at-sign" class="size-5" />
              </button>
              <MentionPicker
                v-if="mentionPickerMounted || (mentionPickerOpen && !isSubmitting)"
                :open="mentionPickerOpen && !isSubmitting"
                :anchor="mentionButton"
                @select="pickMention"
                @close="mentionPickerOpen = false"
              />
            </template>
            <md-filled-button
              data-testid="comment-submit"
              type="button"
              class="comment-submit ml-auto"
              :disabled="buttonDisabled"
              @click="submit"
            >
              {{ isSubmitting ? t(`${prefix}.comments.submitting`) : t(`${prefix}.comments.submit`) }}
            </md-filled-button>
          </div>
        </div>
      </div>
      <FormErrorAlert
        :id="commentErrorId"
        :message="errorMessage"
        :announcement-key="errorSequence"
        variant="inline"
        :test-id="errorMessage ? 'comment-error' : undefined"
        :class="errorMessage ? 'mb-4' : undefined"
      />

      <!-- 精彩回复：整帖的一个切面，只在第一屏给一次，不跟着翻页重复 -->
      <section
        v-if="highlightedComments?.length"
        data-testid="comment-highlighted"
        class="mb-5 rounded-xl border-amber-200/70 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
      >
        <p class="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-300">
          <UIcon name="i-lucide-sparkles" class="size-4" />
          {{ t(`${prefix}.comments.highlighted`) }}
        </p>
        <CommentThreadItem
          v-for="comment in highlightedComments"
          :key="`highlighted-${comment.id}`"
          v-model:reply-draft="replyDraft"
          :comment="comment"
          :prefix="prefix"
          :target-comment-id="targetCommentId"
          :creation-allowed="false"
          :liking-ids="likingIds ?? []"
          :replying-to-id="null"
          :moderating="moderating"
          :current-user-id="currentUser ? String(currentUser.id) : undefined"
          :appearances="appearances"
          @view-user="emit('view-user', $event)"
          @like="handleLike"
          @highlight="emit('comment-highlight', { commentId: $event.id, highlighted: !$event.highlighted })"
        />
      </section>

      <!-- 回复列表重载失败：保留已加载列表并在上方给出紧凑重试条，同时抑制空态 -->
      <LoadErrorState
        v-if="repliesError"
        class="mb-4"
        compact
        :message="repliesError"
        :pending="loadingMore"
        retry-test-id="comment-replies-retry"
        @retry="emit('retry-replies')"
      />

      <!-- 空态 -->
      <div v-if="!comments.length && !repliesError" data-testid="comment-empty" class="rounded-lg bg-slate-50 px-5 py-8 text-center text-sm text-slate-400 dark:bg-slate-950 dark:text-slate-500">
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
        :expanding-ids="expandingIds ?? []"
        :pinnable="pinnable"
        :editable="editable"
        :pinning-ids="pinningIds"
        :editing-ids="editingIds"
        :replying-to-id="replyingToId"
        :submitting="isSubmitting"
        :acceptable="acceptable"
        :deletable="deletable"
        :reportable="reportable && isAuthenticated"
        :moderating="moderating"
        :mentionable="mentionable && isAuthenticated"
        :multiline="multiline"
        :current-user-id="currentUser ? String(currentUser.id) : undefined"
        :appearances="appearances"
        @mention-select="replyMention.insert"
        @view-user="emit('view-user', $event)"
        @like="handleLike"
        @reply-toggle="startReply"
        @reply-submit="submitReply"
        @accept="emit('comment-accept', { commentId: $event.id })"
        @delete="emit('comment-delete', { commentId: $event.id })"
        @report="emit('comment-report', { commentId: $event.id })"
        @highlight="emit('comment-highlight', { commentId: $event.id, highlighted: !$event.highlighted })"
        @expand-children="emit('comment-expand-children', { commentId: $event.id })"
        @comment-pin="emit('comment-pin', $event)"
        @comment-edit="emit('comment-edit', $event)"
      />
      <!-- 分页加载失败时暂停哨兵并展示底部紧凑重试条；否则继续自动加载 -->
      <LoadErrorState
        v-if="loadMoreError"
        class="mt-2"
        compact
        :message="loadMoreError"
        :pending="loadingMore"
        retry-test-id="comment-load-more-retry"
        @retry="emit('retry-load-more')"
      />
      <InfiniteScrollSentinel
        v-else-if="hasMore"
        data-testid="comment-load-sentinel"
        class="mt-2 text-xs"
        :has-more="hasMore"
        :loading-more="loadingMore"
        @load-more="emit('load-more')"
      />
    </template>
  </section>
</template>

<style scoped>
/* 未登录全局评论禁用引导条：隐藏表情与发布工具栏，仅保留居中登录动作入口。 */
.comment-guest-bar {
  display: flex;
  min-height: 3.125rem;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 0.375rem;
  border-radius: 0.75rem;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 48%, transparent);
  background: var(--md-sys-color-surface-container);
  padding: 0.5rem 1rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.875rem;
  cursor: not-allowed;
  user-select: none;
}

.comment-guest-login {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--md-sys-shape-small, 8px);
  background: var(--md-sys-color-primary);
  padding: 0.1875rem 0.6875rem;
  color: var(--md-sys-color-on-primary);
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.25rem;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    transform 120ms ease;
}

.comment-guest-login:hover {
  background: color-mix(in srgb, var(--md-sys-color-on-primary) 10%, var(--md-sys-color-primary));
}

.comment-guest-login:active {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .comment-guest-login {
    transition: none;
  }
}

/* 提交按钮跟着编辑器工具栏的 32px 节奏走：md-filled-button 默认 40px 会把整行撑高 */
.comment-submit {
  --md-filled-button-container-height: 2rem;
  --md-filled-button-label-text-size: 0.8125rem;
}

.comment-sort {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 0.25rem;
  max-width: 100%;
  margin-inline-start: auto;
  padding: 0.125rem;
  border-radius: 0.5rem;
  background: var(--md-sys-color-surface-container-highest);
}

.comment-sort button {
  min-width: 3.75rem;
  min-height: 2rem;
  padding: 0.375rem 0.875rem;
  border-radius: 0.375rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
  transition: background-color 150ms ease, color 150ms ease;
}

.comment-sort button:hover {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-primary);
}

.comment-sort button[aria-pressed='true'] {
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-primary);
}

.comment-sort button:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
}

@media (prefers-reduced-motion: reduce) {
  .comment-sort button { transition: none; }
}

/*
 * main.css 里 `:where(input, textarea, select, dialog)` 给所有输入框铺了
 * surface-container-high 底色。那条规则没有分层，而 Tailwind 的 bg-transparent 在
 * @layer utilities 里——未分层的样式优先级更高，工具类抢不过它。
 * 编辑框现在是"输入区 + 工具条"一个整体，输入必须透出外层容器的底色，
 * 否则会看到上灰下白两截。与 main.css 里 .auth-field-input 的处理同因同法。
 */
[data-testid="comment-input"] {
  background-color: transparent;
}

/*
 * 焦点环画在外层容器上，而不是里面的 input。
 *
 * main.css 的 `:where(…input…):focus-visible` 会给 input 自己描一圈
 * 2px / offset 2px 的 outline。输入框独立成控件时这没问题，但现在编辑框是
 * "输入区 + 工具条" 一个整体，那圈 outline 落在容器边框内侧 → 看起来是双层选框。
 * 所以收掉 input 自己的环，改由容器统一表达焦点（offset -1px 压在 1px 边框上，
 * 视觉上就是边框变粗变亮，不额外外扩挤动布局）。
 * 工具条里的表情 / @ 按钮保留各自的焦点环——键盘用户需要知道焦点具体在哪个按钮上。
 */
[data-testid="comment-input"]:focus-visible {
  outline: none;
}

[data-testid="comment-composer"]:focus-within {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -1px;
}
</style>
