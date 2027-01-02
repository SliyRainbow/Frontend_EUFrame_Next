<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import { commentHtmlToText } from '../../../utils/commentHtml'
import { useAutoGrowTextarea } from '../../../composables/ui/useAutoGrowTextarea'
import type { DraftMention } from '../../../composables/content/useMentionDraft'
import SmileyPicker from '../../shared/SmileyPicker.vue'
import SmileyText from '../../shared/SmileyText.vue'
import RichTextContent from '../../shared/RichTextContent.vue'
import AvatarFrameOverlay from '../../decoration/AvatarFrameOverlay.vue'
import UserTitleBadge from '../../decoration/UserTitleBadge.vue'
import LevelBadge from '../../shared/LevelBadge.vue'
import type { ArticleCommentView } from '../../../features/content/api/articleDetail'
import type { Appearance } from '../../../features/decoration/model/decoration'

const MentionPicker = defineAsyncComponent(() => import('../editor/MentionPicker.vue'))

const props = defineProps<{
  comment: ArticleCommentView
  prefix: string
  targetCommentId: string
  creationAllowed: boolean
  likingIds: string[]
  replyingToId: string | null
  replyDraft: string
  /** 评论或回复提交中（禁用内联回复框输入、快捷键与提交按钮） */
  submitting?: boolean
  /** 论坛提问帖模式：楼主可采纳根评论为最佳答案（文章评论不传） */
  acceptable?: boolean
  /** 论坛模式：作者可删除自己的评论/回复（文章评论不传） */
  deletable?: boolean
  /** 论坛模式：登录用户可举报他人的评论/回复（文章评论不传） */
  reportable?: boolean
  /** 版主/管理员视角：删除按钮对他人评论也可见（判权以后端为准） */
  moderating?: boolean
  /** 回复框可 @ 人 */
  mentionable?: boolean
  /** 回复框多行（Enter 换行、Ctrl/⌘+Enter 发送） */
  multiline?: boolean
  /** 正在展开楼中楼的主楼 id 集合，展开期间按钮进入 busy 态 */
  expandingIds?: string[]
  /** 作品作者视角：根评论可置顶/取消置顶（论坛回复不传，子评论不显示） */
  pinnable?: boolean
  /** 评论/回复作者可内联编辑自己的内容 */
  editable?: boolean
  /** 正在置顶/取消置顶中的评论 id 集合 */
  pinningIds?: string[]
  /** 正在保存编辑中的评论 id 集合 */
  editingIds?: string[]
  /** 当前登录用户 id，用于判定"自己的评论"（删除/举报按钮互斥） */
  currentUserId?: string
  /** 作者们穿着的装扮（userId → 头像框、头衔），由评论区按页批量取好传下来 */
  appearances?: Record<string, Appearance>
}>()

const emit = defineEmits<{
  (event: 'view-user', userId: string): void
  (event: 'like', comment: ArticleCommentView): void
  (event: 'reply-toggle', rootCommentId: string): void
  (event: 'reply-submit', rootCommentId: string, replyToUserId: string): void
  (event: 'update:replyDraft', value: string): void
  (event: 'accept', comment: ArticleCommentView): void
  (event: 'delete', comment: ArticleCommentView): void
  (event: 'report', comment: ArticleCommentView): void
  /** 论坛版主：切换"精彩回复"标记 */
  (event: 'highlight', comment: ArticleCommentView): void
  /** 论坛：展开这条主楼下剩余的楼中楼 */
  (event: 'expand-children', comment: ArticleCommentView): void
  /** 回复框选了一个 @ 对象；文本插入与名单登记都由 CommentPanel 统一处理 */
  (event: 'mention-select', user: DraftMention): void
  /** 作品作者：置顶或取消置顶根评论 */
  (event: 'comment-pin', payload: { commentId: string, pinned: boolean }): void
  /** 评论/回复作者：提交编辑后的正文 */
  (event: 'comment-edit', payload: { commentId: string, content: string }): void
}>()

const mentionPickerOpen = ref(false)
const mentionPickerMounted = ref(false)
const mentionButton = ref<HTMLButtonElement | null>(null)

watch(mentionPickerOpen, (open) => {
  if (open) mentionPickerMounted.value = true
}, { flush: 'sync' })

watch(() => props.submitting, (active) => {
  if (active) mentionPickerOpen.value = false
})

function pickMention(user: DraftMention) {
  if (props.submitting) return
  mentionPickerOpen.value = false
  emit('mention-select', user)
}

function submitReply() {
  if (props.submitting || !props.replyDraft.trim() || !props.comment.userId) return
  emit('reply-submit', props.comment.id, props.comment.userId)
}

function isMine(target: ArticleCommentView): boolean {
  return !!props.currentUserId && target.userId === props.currentUserId
}

/** 自己的评论随时可删；版主/管理员还能删他人的。 */
function canDelete(target: ArticleCommentView): boolean {
  return !!props.deletable && (isMine(target) || !!props.moderating)
}

const editingId = ref<string | null>(null)
const editDraft = ref('')
const editSnapshot = ref<{ content: string, contentHtml?: string, editedAt?: string | null } | null>(null)
const editPendingSave = ref(false)
const { el: editTextareaRef } = useAutoGrowTextarea(editDraft)

function bindEditTextarea(node: unknown) {
  editTextareaRef.value = typeof HTMLTextAreaElement !== 'undefined' && node instanceof HTMLTextAreaElement ? node : null
}

function isEditingBusy(id: string): boolean {
  return (props.editingIds ?? []).includes(id)
}

const isPinning = computed(() => (props.pinningIds ?? []).includes(props.comment.id))

const canPin = computed(() =>
  Boolean(props.pinnable) && !props.comment.authorBanned && !props.comment.contentMasked && !props.comment.pending
)

function canEdit(target: ArticleCommentView): boolean {
  return Boolean(props.editable) && isMine(target) && !target.authorGuest && !target.authorBanned && !target.contentMasked && !target.pending
}

function findTargetInThread(id: string): ArticleCommentView | undefined {
  if (props.comment.id === id) return props.comment
  return props.comment.children?.find(child => child.id === id)
}

function startEdit(target: ArticleCommentView) {
  if (isEditingBusy(target.id)) return
  if (editingId.value === target.id) {
    cancelEdit()
    return
  }
  editingId.value = target.id
  editDraft.value = target.content || (target.contentHtml ? commentHtmlToText(target.contentHtml) : '')
  editSnapshot.value = { content: target.content, contentHtml: target.contentHtml, editedAt: target.editedAt }
  editPendingSave.value = false
}

function cancelEdit() {
  if (editingId.value && isEditingBusy(editingId.value)) return
  editingId.value = null
  editDraft.value = ''
  editSnapshot.value = null
  editPendingSave.value = false
}

function saveEdit(target: ArticleCommentView) {
  if (isEditingBusy(target.id)) return
  const text = editDraft.value.trim()
  if (!text) return
  editSnapshot.value = { content: target.content, contentHtml: target.contentHtml, editedAt: target.editedAt }
  editPendingSave.value = true
  emit('comment-edit', { commentId: target.id, content: text })
  if (props.editingIds === undefined) {
    editingId.value = null
    editDraft.value = ''
    editSnapshot.value = null
    editPendingSave.value = false
  }
}

watch(() => props.editable, (allowed) => {
  if (!allowed) {
    editingId.value = null
    editDraft.value = ''
    editSnapshot.value = null
    editPendingSave.value = false
  }
})

watch(
  () => {
    const id = editingId.value
    if (!id || !editPendingSave.value) return null
    const busy = isEditingBusy(id)
    const target = findTargetInThread(id)
    return [busy, Boolean(target), target?.content, target?.contentHtml, target?.editedAt] as const
  },
  (state, prevState) => {
    if (!state) return
    const [busy, found, content, contentHtml, editedAt] = state
    if (busy) return
    const snapshot = editSnapshot.value
    const changed = !found || !snapshot
      || content !== snapshot.content
      || contentHtml !== snapshot.contentHtml
      || editedAt !== snapshot.editedAt
    if (changed) {
      editingId.value = null
      editDraft.value = ''
      editSnapshot.value = null
      editPendingSave.value = false
      return
    }
    if (prevState) {
      editPendingSave.value = false
    }
  }
)

const { t } = useI18n()
const likingSet = computed(() => new Set(props.likingIds))
const replyDraftModel = computed({
  get: () => props.replyDraft,
  set: value => emit('update:replyDraft', value)
})
const { el: replyTextareaRef } = useAutoGrowTextarea(replyDraftModel)

/** 楼中楼首屏只带前几条；总数更多时给"展开全部"入口。 */
const hiddenChildCount = computed(() =>
  Math.max(0, (props.comment.childCount ?? 0) - (props.comment.children?.length ?? 0)))
const expandingChildren = computed(() => (props.expandingIds ?? []).includes(props.comment.id))

const failedAvatars = ref<Record<string, boolean>>({})

function avatarUrl(raw: string | null | undefined): string {
  const safe = safeImageUrl(raw)
  return safe && !failedAvatars.value[safe] ? safe : ''
}

function markAvatarFailed(source: string) {
  if (!source || failedAvatars.value[source]) return
  failedAvatars.value = { ...failedAvatars.value, [source]: true }
}

/** 这条评论的作者穿着什么；老站游客没有账号，什么都不穿。 */
function appearanceOf(target: ArticleCommentView): Appearance | null {
  if (target.authorGuest || !target.userId) return null
  return props.appearances?.[target.userId] ?? null
}

function authorName(target: ArticleCommentView): string {
  return target.author?.trim() || t('common.userFallback', { id: target.userId })
}
</script>

<template>
  <article
    :id="`comment-${comment.id}`"
    class="flex gap-3 rounded-lg pb-4"
    :class="{ 'comment-target-highlight': targetCommentId === comment.id }"
    data-testid="comment-item"
    :data-comment-id="comment.id"
  >
    <!-- 老站游客不是账号：没有头像、没有主页可去，头像和名字都不做成按钮 -->
    <div
      v-if="comment.authorGuest"
      data-testid="comment-guest-avatar"
      class="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
    >
      <UIcon name="i-lucide-user" class="size-5" />
    </div>
    <button
      v-else
      type="button"
      class="relative size-11 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900"
      :aria-label="authorName(comment)"
      @click="comment.userId && emit('view-user', comment.userId)"
    >
      <img v-if="avatarUrl(comment.avatarUrl)" v-image-failure="markAvatarFailed" loading="lazy" decoding="async" data-testid="comment-avatar-image" class="size-11 rounded-full object-cover" :src="avatarUrl(comment.avatarUrl)" :alt="authorName(comment)">
      <div v-else data-testid="comment-avatar-fallback" class="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-user" class="size-5" />
      </div>
      <AvatarFrameOverlay :src="appearanceOf(comment)?.avatarFrame?.imageUrl" />
    </button>
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <template v-if="comment.authorGuest">
          <span data-testid="comment-guest-author" class="font-bold text-slate-800 dark:text-slate-100">{{ authorName(comment) }}</span>
          <span
            data-testid="comment-guest-badge"
            class="rounded bg-slate-100 px-1 text-[0.625rem] text-slate-400 dark:bg-slate-800"
            :title="t('common.legacyGuest.hint')"
          >{{ t('common.legacyGuest.badge') }}</span>
        </template>
        <template v-else>
          <button type="button" class="font-bold text-slate-800 transition hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300" @click="comment.userId && emit('view-user', comment.userId)">
            {{ authorName(comment) }}
          </button>
          <UserTitleBadge :title="appearanceOf(comment)?.title" />
          <LevelBadge :level="comment.authorLevel ?? 1" size="xs" />
        </template>
        <span v-if="comment.floorNo != null" data-testid="comment-floor-badge" class="rounded bg-slate-100 px-1 text-[0.625rem] text-slate-400 dark:bg-slate-800">
          {{ t(`${prefix}.commentItem.floorBadge`, { no: comment.floorNo }) }}
        </span>
        <span
          v-if="comment.pinned"
          data-testid="comment-pinned-badge"
          class="inline-flex items-center gap-0.5 rounded bg-blue-100 px-1 text-[0.625rem] font-medium text-blue-600 dark:bg-blue-900/50 dark:text-blue-300"
        >
          <UIcon name="i-lucide-pin" class="size-2.5" />
          {{ t('common.commentActions.pinnedBadge') }}
        </span>
        <span
          v-if="comment.accepted"
          data-testid="comment-accepted-badge"
          class="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1 text-[0.625rem] font-medium text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300"
        >
          <UIcon name="i-lucide-badge-check" class="size-2.5" />
          {{ t(`${prefix}.commentItem.acceptedBadge`) }}
        </span>
        <span
          v-if="comment.highlighted"
          data-testid="comment-highlighted-badge"
          class="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 text-[0.625rem] font-medium text-amber-600 dark:bg-amber-900/50 dark:text-amber-300"
        >
          <UIcon name="i-lucide-sparkles" class="size-2.5" />
          {{ t(`${prefix}.commentItem.highlightedBadge`) }}
        </span>
        <span
          v-if="comment.authorBanned"
          data-testid="comment-banned-badge"
          class="rounded bg-red-50 px-1 text-[0.625rem] font-medium text-red-500 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ t('common.bannedAuthor.badge') }}
        </span>
      </div>
      <!-- 封禁作者的楼层照留（别人对它的回复还要有着落），正文换成屏蔽提示 -->
      <p v-if="comment.contentMasked" data-testid="comment-masked" class="mt-1 flex items-center gap-1 text-sm text-slate-400 dark:text-slate-500">
        <UIcon name="i-lucide-ban" class="size-3.5" />{{ t('common.bannedAuthor.masked') }}
      </p>
      <div
        v-else-if="editingId === comment.id"
        data-testid="comment-edit-composer"
        class="mt-2 rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-700 dark:bg-slate-950"
      >
        <textarea
          :ref="bindEditTextarea"
          v-model="editDraft"
          data-testid="comment-edit-input"
          rows="2"
          :aria-label="t('common.commentActions.edit')"
          :disabled="isEditingBusy(comment.id)"
          class="w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-sm leading-relaxed text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100"
          @keydown.enter.ctrl.exact.prevent="saveEdit(comment)"
          @keydown.enter.meta.exact.prevent="saveEdit(comment)"
          @keydown.escape.prevent="cancelEdit"
        />
        <div class="flex items-center justify-end gap-2 px-2.5 pb-2">
          <button
            type="button"
            data-testid="comment-edit-cancel"
            :disabled="isEditingBusy(comment.id)"
            class="h-7 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            @click="cancelEdit"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            data-testid="comment-edit-save"
            :disabled="isEditingBusy(comment.id) || !editDraft.trim()"
            class="ui-surface--primary h-7 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
            @click="saveEdit(comment)"
          >
            {{ isEditingBusy(comment.id) ? t('common.saving') : t('common.save') }}
          </button>
        </div>
      </div>
      <RichTextContent
        v-else-if="comment.contentHtml"
        data-testid="comment-rich-content"
        class="mt-1 text-sm text-slate-700 dark:text-slate-200"
        :html="comment.contentHtml"
        variant="comment"
      />
      <p v-else class="mt-1 text-sm text-slate-700 dark:text-slate-200">
        <SmileyText :text="comment.content" :mentions="comment.mentions" />
      </p>
      <div data-testid="comment-meta-bar" class="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs sm:gap-x-4">
        <span data-testid="comment-posted-at" class="shrink-0 whitespace-nowrap tabular-nums text-slate-400">{{ comment.postedAt }}</span>
        <span
          v-if="comment.editedAt && !comment.contentMasked"
          data-testid="comment-edited-indicator"
          :title="comment.editedAt"
          class="shrink-0 whitespace-nowrap text-slate-400"
        >{{ t('common.commentActions.edited') }}</span>
        <!-- 被屏蔽的楼层不再提供点赞、回复等操作：点赞后端会 403，其余对看不到的内容也没有意义 -->
        <div v-if="!comment.contentMasked" class="flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:gap-x-4">
          <button
            type="button"
            data-testid="comment-like-button"
            :disabled="likingSet.has(comment.id)"
            :class="['inline-flex shrink-0 items-center gap-1 whitespace-nowrap transition disabled:opacity-60', comment.isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400']"
            @click="emit('like', comment)"
          >
            <UIcon name="i-lucide-thumbs-up" class="size-3.5 shrink-0" />
            <span>{{ comment.likes || t(`${prefix}.comments.like`) }}</span>
          </button>
          <button
            v-if="creationAllowed"
            type="button"
            data-testid="comment-reply-button"
            class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-blue-600 dark:hover:text-blue-400"
            @click="emit('reply-toggle', comment.id)"
          >
            {{ replyingToId === comment.id ? t(`${prefix}.comments.cancelReply`) : t(`${prefix}.comments.reply`) }}
          </button>
          <button
            v-if="acceptable && !comment.accepted"
            type="button"
            data-testid="comment-accept-button"
            class="shrink-0 whitespace-nowrap text-emerald-600 transition hover:text-emerald-700"
            @click="emit('accept', comment)"
          >
            {{ t(`${prefix}.commentItem.accept`) }}
          </button>
          <!-- 精彩回复只有版主/管理员能标；楼中楼不参与（老站的精彩也只挑主楼） -->
          <button
            v-if="moderating && comment.floorNo != null"
            type="button"
            data-testid="comment-highlight-button"
            :class="['shrink-0 whitespace-nowrap transition', comment.highlighted ? 'text-amber-600 hover:text-amber-700' : 'text-slate-400 hover:text-amber-600']"
            @click="emit('highlight', comment)"
          >
            {{ comment.highlighted ? t(`${prefix}.commentItem.unhighlight`) : t(`${prefix}.commentItem.highlight`) }}
          </button>
          <!-- 作品作者：置顶/取消置顶根评论（子评论不提供） -->
          <button
            v-if="canPin"
            type="button"
            data-testid="comment-pin-button"
            :disabled="isPinning"
            :class="['shrink-0 whitespace-nowrap transition disabled:opacity-60', comment.pinned ? 'text-blue-600 hover:text-blue-700 dark:text-blue-400' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400']"
            @click="emit('comment-pin', { commentId: comment.id, pinned: !comment.pinned })"
          >
            {{ comment.pinned ? t('common.commentActions.unpin') : t('common.commentActions.pin') }}
          </button>
          <button
            v-if="canEdit(comment)"
            type="button"
            data-testid="comment-edit-button"
            :disabled="isEditingBusy(comment.id)"
            class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-blue-600 disabled:opacity-60 dark:hover:text-blue-400"
            @click="startEdit(comment)"
          >
            {{ editingId === comment.id ? t('common.cancel') : t('common.commentActions.edit') }}
          </button>
          <button
            v-if="canDelete(comment)"
            type="button"
            data-testid="comment-delete-button"
            class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-red-500"
            @click="emit('delete', comment)"
          >
            {{ t('forum.topic.replyDelete') }}
          </button>
          <button
            v-else-if="reportable && !isMine(comment)"
            type="button"
            data-testid="comment-report-button"
            class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-orange-500"
            @click="emit('report', comment)"
          >
            {{ t('report.action') }}
          </button>
        </div>
      </div>

      <!-- 回复框与主评论框同构：输入在上，表情/@ 与提交同处下方工具条 -->
      <div
        v-if="replyingToId === comment.id"
        data-testid="comment-reply-composer"
        class="mt-2 rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-700 dark:bg-slate-950"
      >
        <!-- 多行模式下 Enter 是换行，发送走 Ctrl/⌘+Enter；单行模式保持 Enter 直接发送 -->
        <textarea
          v-if="multiline"
          ref="replyTextareaRef"
          v-model="replyDraftModel"
          data-testid="comment-reply-input"
          rows="1"
          :disabled="Boolean(submitting)"
          :aria-label="t(`${prefix}.comments.replyPlaceholder`, { user: authorName(comment) })"
          :placeholder="t(`${prefix}.comments.replyPlaceholder`, { user: authorName(comment) })"
          class="w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-xs leading-relaxed text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100"
          @keydown.enter.ctrl.exact.prevent="submitReply"
          @keydown.enter.meta.exact.prevent="submitReply"
        />
        <input
          v-else
          v-model="replyDraftModel"
          data-testid="comment-reply-input"
          type="text"
          :disabled="Boolean(submitting)"
          :aria-label="t(`${prefix}.comments.replyPlaceholder`, { user: authorName(comment) })"
          :placeholder="t(`${prefix}.comments.replyPlaceholder`, { user: authorName(comment) })"
          class="w-full bg-transparent px-3 pt-2.5 pb-1.5 text-xs text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100"
          @keyup.enter="submitReply"
        >
        <div class="flex items-center gap-1 px-2 pb-1.5">
          <SmileyPicker :disabled="Boolean(submitting)" @select="!submitting && (replyDraftModel += $event)" />
          <template v-if="mentionable">
            <button
              ref="mentionButton"
              type="button"
              data-testid="comment-reply-mention"
              :disabled="Boolean(submitting)"
              :title="t('creator.editor.richText.mention')"
              :aria-label="t('creator.editor.richText.mention')"
              :aria-expanded="mentionPickerOpen"
              class="grid size-7 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-slate-800"
              @click="!submitting && (mentionPickerOpen = !mentionPickerOpen)"
            >
              <UIcon name="i-lucide-at-sign" class="size-4" />
            </button>
            <MentionPicker
              v-if="mentionPickerMounted || (mentionPickerOpen && !submitting)"
              :open="mentionPickerOpen && !submitting"
              :anchor="mentionButton"
              @select="pickMention"
              @close="mentionPickerOpen = false"
            />
          </template>
          <button
            type="button"
            data-testid="comment-reply-submit"
            :disabled="Boolean(submitting) || !replyDraft.trim()"
            class="ui-surface--primary ml-auto h-7 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
            @click="submitReply"
          >
            {{ submitting ? t(`${prefix}.comments.submitting`) : t(`${prefix}.comments.submit`) }}
          </button>
        </div>
      </div>

      <div v-if="comment.children?.length" class="mt-3 space-y-3 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
        <article
          v-for="child in comment.children"
          :id="`comment-${child.id}`"
          :key="child.id"
          class="flex gap-2 rounded-lg"
          :class="{ 'comment-target-highlight': targetCommentId === child.id }"
          data-testid="comment-reply-item"
          :data-comment-id="child.id"
        >
          <div
            v-if="child.authorGuest"
            data-testid="comment-guest-avatar"
            class="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
          >
            <UIcon name="i-lucide-user" class="size-4" />
          </div>
          <button v-else type="button" class="relative size-8 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900" :aria-label="authorName(child)" @click="child.userId && emit('view-user', child.userId)">
            <img v-if="avatarUrl(child.avatarUrl)" v-image-failure="markAvatarFailed" loading="lazy" decoding="async" class="size-8 rounded-full object-cover" :src="avatarUrl(child.avatarUrl)" :alt="authorName(child)">
            <div v-else class="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              <UIcon name="i-lucide-user" class="size-4" />
            </div>
            <AvatarFrameOverlay :src="appearanceOf(child)?.avatarFrame?.imageUrl" />
          </button>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <template v-if="child.authorGuest">
                <span data-testid="comment-guest-author" class="font-semibold text-slate-700 dark:text-slate-200">{{ authorName(child) }}</span>
                <span
                  data-testid="comment-guest-badge"
                  class="rounded bg-slate-100 px-1 text-[0.625rem] text-slate-400 dark:bg-slate-800"
                  :title="t('common.legacyGuest.hint')"
                >{{ t('common.legacyGuest.badge') }}</span>
              </template>
              <template v-else>
                <button type="button" class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300" @click="child.userId && emit('view-user', child.userId)">
                  {{ authorName(child) }}
                </button>
                <UserTitleBadge :title="appearanceOf(child)?.title" />
              </template>
              <template v-if="child.replyToUser">
                <span class="text-slate-400">{{ t(`${prefix}.comments.replyingTo`) }}</span>
                <span v-if="child.replyToGuest" data-testid="comment-reply-to-guest" class="font-semibold text-slate-700 dark:text-slate-200">{{ child.replyToUser }}</span>
                <button v-else type="button" class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300" @click="child.replyToUserId && emit('view-user', child.replyToUserId)">
                  {{ child.replyToUser }}
                </button>
              </template>
              <span
                v-if="child.authorBanned"
                data-testid="comment-banned-badge"
                class="rounded bg-red-50 px-1 text-[0.625rem] font-medium text-red-500 dark:bg-red-950/50 dark:text-red-300"
              >
                {{ t('common.bannedAuthor.badge') }}
              </span>
            </div>
            <p v-if="child.contentMasked" data-testid="comment-masked" class="mt-0.5 flex items-center gap-1 text-sm text-slate-400 dark:text-slate-500">
              <UIcon name="i-lucide-ban" class="size-3.5" />{{ t('common.bannedAuthor.masked') }}
            </p>
            <div
              v-else-if="editingId === child.id"
              data-testid="comment-edit-composer"
              class="mt-1.5 rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-700 dark:bg-slate-950"
            >
              <textarea
                :ref="bindEditTextarea"
                v-model="editDraft"
                data-testid="comment-edit-input"
                rows="2"
                :aria-label="t('common.commentActions.edit')"
                :disabled="isEditingBusy(child.id)"
                class="w-full resize-none bg-transparent px-3 pt-2 pb-1.5 text-xs leading-relaxed text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100"
                @keydown.enter.ctrl.exact.prevent="saveEdit(child)"
                @keydown.enter.meta.exact.prevent="saveEdit(child)"
                @keydown.escape.prevent="cancelEdit"
              />
              <div class="flex items-center justify-end gap-2 px-2 pb-1.5">
                <button
                  type="button"
                  data-testid="comment-edit-cancel"
                  :disabled="isEditingBusy(child.id)"
                  class="h-7 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  @click="cancelEdit"
                >
                  {{ t('common.cancel') }}
                </button>
                <button
                  type="button"
                  data-testid="comment-edit-save"
                  :disabled="isEditingBusy(child.id) || !editDraft.trim()"
                  class="ui-surface--primary h-7 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
                  @click="saveEdit(child)"
                >
                  {{ isEditingBusy(child.id) ? t('common.saving') : t('common.save') }}
                </button>
              </div>
            </div>
            <RichTextContent
              v-else-if="child.contentHtml"
              class="mt-0.5 text-sm text-slate-700 dark:text-slate-200"
              :html="child.contentHtml"
              variant="comment"
            />
            <p v-else class="mt-0.5 text-sm text-slate-700 dark:text-slate-200">
              <SmileyText :text="child.content" :mentions="child.mentions" />
            </p>
            <div class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:gap-x-3">
              <span class="shrink-0 whitespace-nowrap tabular-nums text-slate-400">{{ child.postedAt }}</span>
              <span
                v-if="child.editedAt && !child.contentMasked"
                data-testid="comment-edited-indicator"
                :title="child.editedAt"
                class="shrink-0 whitespace-nowrap text-slate-400"
              >{{ t('common.commentActions.edited') }}</span>
              <div v-if="!child.contentMasked" class="flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:gap-x-3">
                <button type="button" :disabled="likingSet.has(child.id)" :class="['inline-flex shrink-0 items-center gap-1 whitespace-nowrap transition disabled:opacity-60', child.isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400']" @click="emit('like', child)">
                  <UIcon name="i-lucide-thumbs-up" class="size-3 shrink-0" />
                  <span>{{ child.likes || t(`${prefix}.comments.like`) }}</span>
                </button>
                <button
                  v-if="canEdit(child)"
                  type="button"
                  data-testid="comment-edit-button"
                  :disabled="isEditingBusy(child.id)"
                  class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-blue-600 disabled:opacity-60 dark:hover:text-blue-400"
                  @click="startEdit(child)"
                >
                  {{ editingId === child.id ? t('common.cancel') : t('common.commentActions.edit') }}
                </button>
                <button
                  v-if="canDelete(child)"
                  type="button"
                  class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-red-500"
                  @click="emit('delete', child)"
                >
                  {{ t('forum.topic.replyDelete') }}
                </button>
                <button
                  v-else-if="reportable && !isMine(child)"
                  type="button"
                  class="shrink-0 whitespace-nowrap text-slate-400 transition hover:text-orange-500"
                  @click="emit('report', child)"
                >
                  {{ t('report.action') }}
                </button>
              </div>
            </div>
          </div>
        </article>

        <!-- 回复按页追加，按钮显示尚未加载的条数。 -->
        <button
          v-if="hiddenChildCount > 0"
          type="button"
          data-testid="comment-expand-children"
          :disabled="expandingChildren"
          class="inline-flex items-center gap-1 text-xs text-blue-600 transition hover:text-blue-700 disabled:opacity-60 dark:text-blue-400"
          @click="emit('expand-children', comment)"
        >
          <UIcon
            :name="expandingChildren ? 'i-lucide-loader-2' : 'i-lucide-chevron-down'"
            :class="['size-3.5', expandingChildren && 'animate-spin']"
          />
          {{ t('common.commentRepliesMore', { count: hiddenChildCount }) }}
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* 回复输入要透出编辑框容器的底色；main.css 的 :where(input,…) 未分层，
   Tailwind 的 bg-transparent 抢不过它（详见 CommentPanel 里的同款说明）。 */
[data-testid="comment-reply-input"],
[data-testid="comment-edit-input"] {
  background-color: transparent;
}

/* 焦点环同样画在外层，避免容器边框 + input 自带 outline 的双层选框
   （详见 CommentPanel 里的同款说明）。 */
[data-testid="comment-reply-input"]:focus-visible,
[data-testid="comment-edit-input"]:focus-visible {
  outline: none;
}

[data-testid="comment-reply-composer"]:focus-within,
[data-testid="comment-edit-composer"]:focus-within {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -1px;
}

.comment-target-highlight {
  animation: comment-target-flash 1.8s ease-out 2;
}

@keyframes comment-target-flash {
  0%, 100% { background-color: transparent; }
  35% { background-color: rgb(219 234 254 / 0.9); }
}

:global(.dark) .comment-target-highlight {
  animation-name: comment-target-flash-dark;
}

@keyframes comment-target-flash-dark {
  0%, 100% { background-color: transparent; }
  35% { background-color: rgb(30 58 138 / 0.42); }
}

@media (prefers-reduced-motion: reduce) {
  .comment-target-highlight {
    animation-duration: 0.01ms;
    background-color: rgb(219 234 254 / 0.9);
  }

  :global(.dark) .comment-target-highlight {
    background-color: rgb(30 58 138 / 0.42);
  }
}
</style>
