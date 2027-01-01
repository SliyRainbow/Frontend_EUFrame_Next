<script setup lang="ts">
/**
 * 创作者中心的论坛发帖/编辑表单：版块 / 类型（讨论·提问）/ 标题 / 图片封面 /
 * 话题（至多一个）/ 标签（至多五个）/ TipTap 富文本正文 / 阅读权限 / 投票。
 * 外壳布局与 ContentEditorShell（视频/音乐编辑器）保持一致：
 * 图标标题头 + surface 卡片 + 主列（标题/正文）+ 副列（设置）+ 吸底提交栏。
 *
 * 模式：
 *   - 新建：发布 / 存草稿两个动作；发布成功跳详情，先审后发时提示等待审核。
 *   - 编辑（传入 topicId）：草稿可改全部字段并可发布；已发布/待审/被驳回
 *     只能改正文域字段（版块/类型/投票锁定），被驳回帖保存后自动重新送审。
 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n, useRuntimeConfig, navigateTo } from '#imports'
import ContentRichTextEditor from '../content/editor/ContentRichTextEditor.vue'
import ForumSubjectPicker from './ForumSubjectPicker.vue'
import IconButton from '../ui/IconButton.vue'
import UnsavedChangesGuard from '../ui/UnsavedChangesGuard.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useForumQuickPostHandoff } from '../../composables/forum/useForumQuickPostHandoff'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useRadiogroup } from '../../composables/ui/useRadiogroup'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import {
  createForumTopic,
  fetchForumTopic,
  publishForumTopic,
  updateForumTopic,
  type ForumTopicStatus,
  type ForumTopicType,
  type ForumViewAccess,
  type ForumPollKind,
  type UpdateForumTopicPayload
} from '../../features/forum/api/forum'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { useUploadPolicy } from '../../composables/system/useUploadPolicy'
import { ApiError } from '../../services/http'
import { commentTextToHtml } from '../../utils/commentHtml'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { forumTitleError, FORUM_TITLE_MAX_LENGTH } from '../../features/forum/model/topicWriting'
import { forumHiddenRuleLabels } from '../../features/forum/presentation/hiddenContent'

const props = defineProps<{
  /** 编辑既有帖子；缺省为新建。 */
  topicId?: string
  initialBoard?: string
  initialPoll?: boolean
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const feedback = useFeedback()
const { boards, load: loadBoards } = useForumBoards()
const { canModerate } = useForumModeration({ immediate: true })
const handoff = useForumQuickPostHandoff()
const siteSettings = useSiteSettings()
const { profile } = useCurrentUserProfile()
const { sessionKey, isAuthenticated, isBackoffice } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, isAuthenticated.value, props.topicId]))
const requests = useRequestScope(identity)

const editing = computed(() => !!props.topicId)
/** 编辑目标的当前状态；null 表示还没加载完 */
const loadedStatus = ref<ForumTopicStatus | null>(null)
const loadedVersion = ref<number | null>(null)
const loadingTopic = ref(false)
const topicLoadFailed = ref(false)
const isDraftTarget = computed(() => loadedStatus.value === 'DRAFT')
const loadedPollVoterCount = ref(0)
/** 已发布帖子锁定版块、类型与投票；待审/被驳回但尚未产生投票的帖子仍允许修正投票选项 */
const structureLocked = computed(() => editing.value && loadedStatus.value !== null && !isDraftTarget.value)
const pollLocked = computed(() =>
  editing.value
  && loadedStatus.value !== null
  && (loadedStatus.value === 'PUBLISHED' || loadedPollVoterCount.value > 0)
)

const board = ref('')
const type = ref<ForumTopicType>('DISCUSSION')
const title = ref('')
const coverImage = ref('')
// 封面按站内小图的规则上传（格式、大小由后台上传设置决定），先在前端预检
const { upload: uploadCover, uploading: coverUploading, accept: coverAccept } = useFileUpload()
const uploadPolicy = useUploadPolicy()
const topicName = ref('')
const tagInput = ref('')
const tags = ref<string[]>([])
const content = ref('')
const viewAccess = ref<ForumViewAccess>('PUBLIC')
const pollEnabled = ref(false)
const pollKind = ref<ForumPollKind>('SINGLE')
const pollDuration = ref<number | 'keep'>(0)
const existingDeadline = ref<string | null>(null)
const pollOptions = ref<string[]>(['', ''])
const distinctPollOptions = computed(() => [...new Set(pollOptions.value.map(option => option.trim()).filter(Boolean))])
const submitting = ref(false)
const savingDraft = ref(false)
const bodyImagesPending = ref(false)
interface EditorDraftBaseline {
  board: string
  type: ForumTopicType
  title: string
  coverImage: string
  topicName: string
  tags: readonly string[]
  content: string
  viewAccess: ForumViewAccess
  pollEnabled: boolean
  pollKind: ForumPollKind
  pollDuration: number | 'keep'
  pollOptions: readonly string[]
}

const savedBaseline = shallowRef<EditorDraftBaseline | null>(null)
const formError = ref<string | null>(null)
const coverFileInput = ref<HTMLInputElement | null>(null)
const canWrite = computed(() => isAuthenticated.value && !loadingTopic.value
  && (!editing.value || loadedStatus.value !== null) && !submitting.value && !savingDraft.value
  && !coverUploading.value && !bodyImagesPending.value)
const publishingNewOrDraft = computed(() => !editing.value || isDraftTarget.value)
const canBypassCommunityPolicy = computed(() =>
  Boolean(isBackoffice?.value) || Boolean(board.value && canModerate(board.value))
)
const postingRestrictionReason = computed<string | null>(() => {
  if (!isAuthenticated.value || !publishingNewOrDraft.value || canBypassCommunityPolicy.value) return null
  const policy = siteSettings.community.value
  if (!policy.allowNewThreads) return t('forum.policy.newThreadsClosed')
  if (policy.minLevelToPost > 0 && profile.value && profile.value.level < policy.minLevelToPost) {
    return t('forum.policy.minLevelRequired', { level: policy.minLevelToPost })
  }
  return null
})

const hasContent = computed(() =>
  content.value.replace(/<[^>]*>/g, '').trim().length > 0 || /<img\b/i.test(content.value)
)

function sameStringList(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

function captureBaseline(): EditorDraftBaseline {
  return {
    board: board.value,
    type: type.value,
    title: title.value,
    coverImage: coverImage.value,
    topicName: topicName.value,
    tags: [...tags.value],
    content: content.value,
    viewAccess: viewAccess.value,
    pollEnabled: pollEnabled.value,
    pollKind: pollKind.value,
    pollDuration: pollDuration.value,
    pollOptions: [...pollOptions.value]
  }
}

const dirty = computed(() => {
  if (loadingTopic.value) return false
  const baseline = savedBaseline.value
  if (!baseline) return false
  return board.value !== baseline.board
    || type.value !== baseline.type
    || title.value !== baseline.title
    || coverImage.value !== baseline.coverImage
    || topicName.value !== baseline.topicName
    || viewAccess.value !== baseline.viewAccess
    || pollEnabled.value !== baseline.pollEnabled
    || pollKind.value !== baseline.pollKind
    || pollDuration.value !== baseline.pollDuration
    || !sameStringList(tags.value, baseline.tags)
    || !sameStringList(pollOptions.value, baseline.pollOptions)
    || content.value !== baseline.content
})
const boardOptions = computed(() => boards.value.map(item => ({ value: item.slug, label: item.name })))
const VIEW_ACCESS_OPTIONS: ForumViewAccess[] = ['PUBLIC', 'SIGNIN', 'REPLY', 'VIP']
const viewAccessOptions = computed(() => VIEW_ACCESS_OPTIONS.map(option => ({
  value: option,
  label: t(`forum.editor.viewAccessOptions.${option}`)
})))
const POLL_KINDS: ForumPollKind[] = ['SINGLE', 'MULTIPLE', 'PK']
const {
  radiogroupRef: pollKindRadiogroupRef,
  radiogroupAttrs: pollKindRadiogroupAttrs,
  optionAttrs: pollKindOptionAttrs,
  onKeydown: onPollKindKeydown
} = useRadiogroup<ForumPollKind>({
  keys: POLL_KINDS,
  activeKey: pollKind,
  onSelect: (kind) => { pollKind.value = kind }
})
const POLL_KIND_ICONS: Record<ForumPollKind, string> = {
  SINGLE: 'i-lucide-circle-dot',
  MULTIPLE: 'i-lucide-check-check',
  PK: 'i-lucide-swords'
}
const POLL_MAX_OPTIONS = 8
const POLL_DURATIONS = [
  { value: 0, labelKey: 'forum.editor.pollDurations.forever' },
  { value: 1, labelKey: 'forum.editor.pollDurations.d1' },
  { value: 7, labelKey: 'forum.editor.pollDurations.d7' },
  { value: 30, labelKey: 'forum.editor.pollDurations.d30' }
]
const pollDurationOptions = computed(() => [
  ...(existingDeadline.value ? [{ value: 'keep', label: t('forum.editor.pollDurations.keep') }] : []),
  ...POLL_DURATIONS.map(duration => ({ value: String(duration.value), label: t(duration.labelKey) }))
])

function onPollDurationChange(next: string) {
  if (next === 'keep') {
    pollDuration.value = 'keep'
    return
  }
  const parsed = Number.parseInt(next, 10)
  if (Number.isFinite(parsed)) pollDuration.value = parsed
}

function addPollOption() {
  if (pollOptions.value.length < 8) pollOptions.value = [...pollOptions.value, '']
}

function removePollOption(index: number) {
  if (pollOptions.value.length > 2) {
    pollOptions.value = pollOptions.value.filter((_, i) => i !== index)
  }
}

// PK 是固定两方对决
watch(pollKind, (kind) => {
  if (kind === 'PK' && pollOptions.value.length > 2) {
    pollOptions.value = pollOptions.value.slice(0, 2)
  }
})

function resetForm() {
  loadedStatus.value = null
  loadedVersion.value = null
  loadingTopic.value = false
  topicLoadFailed.value = false
  board.value = ''
  type.value = 'DISCUSSION'
  title.value = ''
  coverImage.value = ''
  content.value = ''
  viewAccess.value = 'PUBLIC'
  topicName.value = ''
  tagInput.value = ''
  tags.value = []
  pollEnabled.value = false
  pollKind.value = 'SINGLE'
  pollDuration.value = 0
  existingDeadline.value = null
  pollOptions.value = ['', '']
  submitting.value = false
  savingDraft.value = false
  savedBaseline.value = null
  formError.value = null
}

async function loadTopic() {
  const request = requests.begin(true)
  const target = props.topicId
  resetForm()
  if (!isAuthenticated.value) {
    handoff.clear()
    request.finish()
    return
  }
  loadingTopic.value = true
  try {
    if (target) {
      const [, detail] = await Promise.all([
        loadBoards(),
        fetchForumTopic(target, { apiBase, signal: request.signal })
      ])
      if (!request.current()) return
      loadedStatus.value = detail.status
      loadedVersion.value = detail.version ?? null
      board.value = detail.boardSlug
      type.value = detail.type
      title.value = detail.title
      coverImage.value = detail.coverImage
      content.value = detail.contentHtml
      viewAccess.value = detail.topicViewAccess ?? detail.viewAccess
      topicName.value = detail.labels.find(label => label.kind === 'TOPIC')?.name ?? ''
      tags.value = detail.labels.filter(label => label.kind === 'TAG').map(label => label.name)
      loadedPollVoterCount.value = detail.poll?.voterCount ?? 0
      if (detail.poll && (detail.status === 'DRAFT' || ((detail.status === 'PENDING' || detail.status === 'REJECTED') && detail.poll.voterCount === 0))) {
        pollEnabled.value = true
        pollKind.value = detail.poll.kind
        existingDeadline.value = detail.poll.endAt
        pollDuration.value = existingDeadline.value ? 'keep' : 0
        pollOptions.value = detail.poll.options.map(option => option.label)
      }
    } else {
      await loadBoards()
      if (!request.current()) return
      const draft = handoff.consume(sessionKey.value)
      if (draft) {
        if (draft.board && boards.value.some(item => item.slug === draft.board)) {
          board.value = draft.board
        }
        type.value = draft.type
        title.value = draft.title
        topicName.value = draft.topicName
        content.value = commentTextToHtml(draft.text, [], draft.images)
        if (draft.cover && draft.images.includes(draft.cover)) {
          coverImage.value = draft.cover
        }
      }
      if (props.initialPoll) {
        pollEnabled.value = true
      }
    }
    if (!board.value) board.value = boards.value.find(item => item.slug === props.initialBoard)?.slug ?? boards.value[0]?.slug ?? ''
    savedBaseline.value = captureBaseline()
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    if (request.current()) {
      topicLoadFailed.value = true
      formError.value = resolveErrorMessage(err, t, 'forum.editor.loadFailed')
    }
  } finally {
    if (request.current()) loadingTopic.value = false
    request.finish()
  }
}

watch(sessionKey, () => { handoff.clear() }, { flush: 'sync' })
watch(() => props.initialPoll, (enabled) => {
  if (!editing.value && enabled) pollEnabled.value = true
})
watch(identity, () => { void loadTopic() }, { flush: 'sync' })
onMounted(() => { void loadTopic() })

function addTag() {
  const name = tagInput.value.trim()
  tagInput.value = ''
  if (!name || tags.value.includes(name)) return
  if (name.length > 24) {
    formError.value = t('forum.editor.tagsPlaceholder')
    return
  }
  if (tags.value.length >= 5) return
  tags.value = [...tags.value, name]
}

function removeTag(name: string) {
  tags.value = tags.value.filter(tag => tag !== name)
}

async function onCoverPicked(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file || !canWrite.value) return
  const request = requests.begin()
  try {
    const url = await uploadCover(file)
    if (request.current()) coverImage.value = url
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    if (request.current()) feedback.error({ title: resolveErrorMessage(err, t, 'forum.loadFailed') })
  } finally {
    if (request.current() && coverFileInput.value) coverFileInput.value.value = ''
    request.finish()
  }
}

function validateForm(): boolean {
  const invalidTitle = forumTitleError(title.value)
  if (invalidTitle) {
    formError.value = t(invalidTitle)
    return false
  }
  if (!hasContent.value) {
    formError.value = t('forum.editor.contentRequired')
    return false
  }
  if (pollEnabled.value && distinctPollOptions.value.length < 2) {
    formError.value = t('forum.editor.pollOptionsRequired')
    return false
  }
  return true
}

function buildPollSpec() {
  if (!pollEnabled.value) return undefined
  return {
    kind: pollKind.value, options: distinctPollOptions.value,
    ...(pollDuration.value === 'keep' ? { keepDeadline: true } : { durationDays: pollDuration.value || undefined })
  }
}

/** 编辑载荷：话题/标签整体重设；版块/类型/投票仅草稿可带。 */
function buildUpdatePayload(): UpdateForumTopicPayload {
  return {
    board: isDraftTarget.value ? board.value : undefined,
    type: isDraftTarget.value ? type.value : undefined,
    title: title.value.trim(),
    content: content.value,
    coverImage: coverImage.value,
    topic: topicName.value.trim() || undefined,
    tags: tags.value,
    viewAccess: viewAccess.value,
    poll: !pollLocked.value ? buildPollSpec() : undefined,
    version: loadedVersion.value ?? undefined
  }
}

/** 主按钮：新建=发布；草稿编辑=保存并发布；其余编辑=保存修改。 */
async function submit() {
  if (postingRestrictionReason.value) {
    formError.value = postingRestrictionReason.value
    return
  }
  if (!canWrite.value || !validateForm()) return
  const request = requests.begin()
  const target = props.topicId
  const status = loadedStatus.value
  const options = { apiBase, signal: request.signal }
  submitting.value = true
  formError.value = null
  try {
    if (!target) {
      const created = await createForumTopic({
        board: board.value,
        title: title.value.trim(),
        content: content.value,
        type: type.value,
        coverImage: coverImage.value || undefined,
        topic: topicName.value.trim() || undefined,
        tags: tags.value,
        viewAccess: viewAccess.value,
        poll: buildPollSpec()
      }, options)
      if (!request.current()) return
      savedBaseline.value = captureBaseline()
      feedback.success({
        title: created.status === 'PENDING' ? t('forum.editor.pendingNotice') : t('forum.editor.success')
      })
      await navigateTo(created.status === 'PUBLISHED' ? `/community/topic/${created.id}` : '/creator/topics')
      return
    }

    await updateForumTopic(target, buildUpdatePayload(), options)
    if (!request.current()) return
    if (status === 'DRAFT') {
      const published = await publishForumTopic(target, options)
      if (!request.current()) return
      savedBaseline.value = captureBaseline()
      feedback.success({
        title: published.status === 'PENDING' ? t('forum.editor.pendingNotice') : t('forum.editor.success')
      })
      await navigateTo(published.status === 'PUBLISHED' ? `/community/topic/${published.id}` : '/creator/topics')
      return
    }
    savedBaseline.value = captureBaseline()
    feedback.success({ title: t('forum.editor.updateSuccess') })
    await navigateTo(status === 'PUBLISHED' ? `/community/topic/${target}` : '/creator/topics')
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    if (request.current()) formError.value = resolveErrorMessage(err, t, 'forum.loadFailed')
  } finally {
    if (request.current()) submitting.value = false
    request.finish()
  }
}

/** 存草稿：新建 → draft=true 落库进"我的帖子"；草稿编辑 → 保存后保持草稿。 */
async function saveDraft() {
  if (!canWrite.value || structureLocked.value || !validateForm()) return
  const request = requests.begin()
  const target = props.topicId
  const options = { apiBase, signal: request.signal }
  savingDraft.value = true
  formError.value = null
  try {
    if (!target) {
      await createForumTopic({
        board: board.value,
        title: title.value.trim(),
        content: content.value,
        type: type.value,
        coverImage: coverImage.value || undefined,
        topic: topicName.value.trim() || undefined,
        tags: tags.value,
        viewAccess: viewAccess.value,
        poll: buildPollSpec(),
        draft: true
      }, options)
    } else {
      await updateForumTopic(target, buildUpdatePayload(), options)
    }
    if (!request.current()) return
    savedBaseline.value = captureBaseline()
    feedback.success({ title: t('forum.editor.draftSaved') })
    await navigateTo('/creator/topics')
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    if (request.current()) formError.value = resolveErrorMessage(err, t, 'forum.loadFailed')
  } finally {
    if (request.current()) savingDraft.value = false
    request.finish()
  }
}

const submitLabel = computed(() => {
  if (submitting.value) return t('forum.editor.submitting')
  if (!editing.value || isDraftTarget.value) return t('forum.editor.submit')
  return t('forum.editor.updateSubmit')
})
</script>

<template>
  <div data-testid="forum-topic-editor" class="mx-auto w-full max-w-[96rem] pb-2 text-[var(--md-sys-color-on-surface)]">
    <div class="mb-5 flex min-h-14 items-center gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
        <UIcon name="i-lucide-messages-square" class="size-5" />
      </span>
      <div class="min-w-0">
        <h1 class="truncate text-xl font-bold">
          {{ editing ? t('forum.editor.editHeading') : t('forum.editor.heading') }}
        </h1>
        <p class="truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.types.FORUM.description') }}
        </p>
      </div>
    </div>

    <p
      v-if="loadingTopic"
      data-testid="forum-editor-loading"
      class="mb-4 flex items-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin motion-reduce:animate-none" />
      {{ t('messages.loading') }}
    </p>

    <p
      v-if="postingRestrictionReason"
      data-testid="forum-posting-policy-notice"
      role="status"
      class="mb-4 rounded-lg bg-[var(--md-custom-color-warning-container)] px-4 py-3 text-sm text-[var(--md-custom-color-on-warning-container)]"
    >
      {{ postingRestrictionReason }}
    </p>

    <div class="space-y-8 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-6">
      <section class="space-y-5">
        <header>
          <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('creator.editor.commonSection') }}
          </h2>
          <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('forum.editor.requiredHint') }}
          </p>
        </header>

        <div class="forum-fields-layout">
          <div class="forum-fields-primary">
            <label class="forum-field-title block space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('creator.editor.title') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
              <input
                v-model="title"
                data-testid="editor-title"
                type="text"
                :maxlength="FORUM_TITLE_MAX_LENGTH"
                :placeholder="t('forum.editor.titlePlaceholder')"
                class="h-12 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-4 text-base font-medium outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              >
            </label>

            <div class="forum-field-body space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('creator.editor.body') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
              <ClientOnly>
                <ContentRichTextEditor
                  v-model="content"
                  images="upload"
                  :max-length="300000"
                  :preserved-hidden-rules="forumHiddenRuleLabels"
                  mentions
                  test-id="editor-content"
                  @images-pending="bodyImagesPending = $event"
                />
                <template #fallback>
                  <div data-testid="editor-content-loading" class="min-h-[16rem] rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)]" aria-busy="true">
                    <span class="sr-only">{{ t('creator.editor.richText.loading') }}</span>
                  </div>
                </template>
              </ClientOnly>
            </div>

            <!-- 投票：未开启时仅为单行紧凑开关条；已发布或已有用户投票后隐藏 -->
            <div
              v-if="!pollLocked"
              data-testid="forum-poll-card"
              class="forum-field-poll rounded-xl transition-colors"
              :class="pollEnabled
                ? 'space-y-3.5 border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-low)] p-4'
                : 'border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)]/60 px-3.5 py-2.5'"
            >
              <label class="flex cursor-pointer items-center justify-between gap-3">
                <span class="flex min-w-0 items-center gap-2">
                  <UIcon name="i-lucide-vote" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                  <span class="shrink-0 text-sm font-medium leading-5 text-[var(--md-sys-color-on-surface)]">{{ t('forum.editor.pollLabel') }}</span>
                  <span class="truncate text-xs leading-4 text-[var(--md-sys-color-on-surface-variant)]" :class="{ 'hidden sm:inline': !pollEnabled }">{{ t('forum.editor.pollHint') }}</span>
                </span>

                <span class="relative inline-flex h-6 w-11 shrink-0 items-center">
                  <input
                    v-model="pollEnabled"
                    type="checkbox"
                    data-testid="editor-poll-toggle"
                    class="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
                  >
                  <span
                    aria-hidden="true"
                    class="pointer-events-none inline-flex h-6 w-11 items-center rounded-full border-2 p-0.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--md-sys-color-primary)] peer-focus-visible:ring-offset-2"
                    :class="pollEnabled
                      ? 'justify-end border-transparent bg-[var(--md-sys-color-primary)]'
                      : 'justify-start border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-highest)]'"
                  >
                    <span
                      class="grid place-items-center rounded-full transition-all"
                      :class="pollEnabled
                        ? 'size-4 bg-[var(--md-sys-color-on-primary)] text-[var(--md-sys-color-primary)]'
                        : 'ml-0.5 size-3.5 bg-[var(--md-sys-color-outline)] text-transparent'"
                    >
                      <UIcon v-if="pollEnabled" name="i-lucide-check" class="size-2.5" />
                    </span>
                  </span>
                </span>
              </label>

              <div v-if="pollEnabled" class="space-y-3.5 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-3.5">
                <div class="flex flex-wrap items-end justify-between gap-3">
                  <div class="space-y-1">
                    <span class="block text-xs font-medium leading-4 text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.editor.pollModeLabel') }}</span>
                    <div
                      ref="pollKindRadiogroupRef"
                      v-bind="pollKindRadiogroupAttrs"
                      :aria-label="t('forum.editor.pollModeLabel')"
                      class="inline-flex h-10 items-center rounded-lg bg-[var(--md-sys-color-surface-container-high)] p-1"
                      @keydown="onPollKindKeydown"
                    >
                      <button
                        v-for="kind in POLL_KINDS"
                        :key="kind"
                        type="button"
                        v-bind="pollKindOptionAttrs(kind)"
                        :data-testid="`editor-poll-kind-${kind.toLowerCase()}`"
                        class="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors"
                        :class="pollKind === kind
                          ? 'bg-[var(--md-sys-color-primary-container)] font-semibold text-[var(--md-sys-color-on-primary-container)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'"
                        @click="pollKind = kind"
                      >
                        <UIcon :name="POLL_KIND_ICONS[kind]" class="size-3.5" />
                        {{ t(`forum.editor.pollKind.${kind}`) }}
                      </button>
                    </div>
                  </div>

                  <div class="w-full sm:w-44">
                    <UMdSelect
                      size="sm"
                      :model-value="String(pollDuration)"
                      :options="pollDurationOptions"
                      :label="t('forum.editor.pollDuration')"
                      test-id="editor-poll-duration"
                      @update:model-value="onPollDurationChange"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div
                    v-for="(option, index) in pollOptions"
                    :key="index"
                    class="flex h-11 items-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-2.5 focus-within:ring-2 focus-within:ring-[var(--md-sys-color-primary)]"
                  >
                    <span
                      aria-hidden="true"
                      class="grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold tabular-nums"
                      :class="pollKind === 'PK'
                        ? (index === 0
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]')
                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'"
                    >
                      {{ pollKind === 'PK' ? (index === 0 ? 'A' : 'B') : index + 1 }}
                    </span>
                    <input
                      v-model="pollOptions[index]"
                      type="text"
                      maxlength="64"
                      :aria-label="t('forum.editor.pollOptionPlaceholder', { no: index + 1 })"
                      :placeholder="t('forum.editor.pollOptionPlaceholder', { no: index + 1 })"
                      class="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                    >
                    <button
                      v-if="pollOptions.length > 2"
                      type="button"
                      class="grid size-7 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-error)]"
                      :title="t('forum.editor.pollRemoveOption', { no: index + 1 })"
                      :aria-label="t('forum.editor.pollRemoveOption', { no: index + 1 })"
                      @click="removePollOption(index)"
                    >
                      <UIcon name="i-lucide-x" class="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2">
                  <button
                    v-if="pollKind !== 'PK' && pollOptions.length < POLL_MAX_OPTIONS"
                    type="button"
                    class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90"
                    @click="addPollOption"
                  >
                    <UIcon name="i-lucide-plus" class="size-3.5" />
                    {{ t('forum.editor.pollAddOption') }}
                  </button>
                  <span class="ml-auto text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('forum.editor.pollOptionsCount', { count: pollOptions.length, max: pollKind === 'PK' ? 2 : POLL_MAX_OPTIONS }) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <aside :aria-label="t('forum.editor.secondaryFieldsLabel')" class="forum-fields-secondary">
            <!-- 封面：仅图片（与其余五类投稿编辑器保持一致，置于右栏顶部与左栏标题基线对齐） -->
            <div class="forum-field-cover space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('forum.editor.cover') }}</span>
              <input ref="coverFileInput" type="file" :accept="coverAccept" class="sr-only" @change="onCoverPicked">

              <div v-if="coverImage" class="overflow-hidden rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
                <img loading="lazy" decoding="async" :src="coverImage" alt="" class="aspect-video w-full object-cover">
                <div class="flex items-center justify-end gap-1 border-t border-[var(--md-sys-color-outline-variant)] px-2 py-1.5">
                  <button
                    type="button"
                    data-testid="editor-cover-upload"
                    :disabled="coverUploading"
                    class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40"
                    :title="t('forum.editor.coverUpload')"
                    :aria-label="t('forum.editor.coverUpload')"
                    @click="coverFileInput?.click()"
                  >
                    <UIcon name="i-lucide-upload" class="size-4" />
                  </button>
                  <button
                    type="button"
                    class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]"
                    :title="t('forum.editor.coverRemove')"
                    :aria-label="t('forum.editor.coverRemove')"
                    @click="coverImage = ''"
                  >
                    <UIcon name="i-lucide-trash-2" class="size-4" />
                  </button>
                </div>
              </div>

              <div v-else class="grid min-h-32 place-items-center rounded-lg border border-dashed border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-4 text-center">
                <div>
                  <UIcon name="i-lucide-image-plus" class="mx-auto size-7 text-[var(--md-sys-color-on-surface-variant)]" />
                  <div class="mt-3">
                    <button
                      type="button"
                      data-testid="editor-cover-upload"
                      :disabled="coverUploading"
                      class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-40"
                      @click="coverFileInput?.click()"
                    >
                      <UIcon name="i-lucide-upload" class="size-4" />
                      {{ coverUploading ? t('forum.editor.coverUploading') : t('forum.editor.coverUpload') }}
                    </button>
                  </div>
                  <p class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('forum.editor.coverHint', { rules: uploadPolicy.hint('siteImage') }) }}
                  </p>
                </div>
              </div>
            </div>

            <div class="forum-field-board">
              <UMdSelect
                size="md"
                :model-value="board"
                :options="boardOptions"
                :label="t('forum.editor.board')"
                :disabled="structureLocked"
                test-id="editor-board"
                @update:model-value="board = $event"
              />
            </div>

            <div class="forum-field-type space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('forum.editor.type') }}</span>
              <div class="flex h-11 gap-2">
                <button
                  v-for="option in (['DISCUSSION', 'QUESTION'] as const)"
                  :key="option"
                  type="button"
                  :data-testid="`editor-type-${option.toLowerCase()}`"
                  :disabled="structureLocked"
                  :class="[
                    'flex-1 rounded-lg text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                    type === option
                      ? 'bg-[var(--md-sys-color-primary-container)] font-medium text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                  @click="type = option"
                >
                  {{ option === 'QUESTION' ? t('forum.editor.typeQuestion') : t('forum.editor.typeDiscussion') }}
                </button>
              </div>
            </div>

            <div class="forum-field-access">
              <UMdSelect
                size="md"
                :model-value="viewAccess"
                :options="viewAccessOptions"
                :label="t('forum.editor.viewAccess')"
                test-id="editor-view-access"
                @update:model-value="viewAccess = $event as ForumViewAccess"
              />
            </div>

            <div class="forum-field-topic block space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('forum.editor.topicLabel') }}</span>
              <div><ForumSubjectPicker v-model="topicName" :disabled="!canWrite" /></div>
            </div>

            <div class="forum-field-tags space-y-1.5">
              <label for="forum-editor-tag-input" class="block text-sm font-medium leading-5">{{ t('forum.editor.tagsLabel') }}</label>
              <div class="flex gap-2">
                <input
                  id="forum-editor-tag-input"
                  v-model="tagInput"
                  data-testid="editor-tag-input"
                  type="text"
                  maxlength="24"
                  :disabled="tags.length >= 5"
                  :placeholder="t('forum.editor.tagsPlaceholder')"
                  class="h-11 min-w-0 flex-1 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)] disabled:opacity-50"
                  @keydown.enter.prevent="addTag"
                >
                <button
                  type="button"
                  class="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-50"
                  :disabled="tags.length >= 5"
                  :title="t('creator.editor.addTag')"
                  :aria-label="t('creator.editor.addTag')"
                  @click="addTag"
                >
                  <UIcon name="i-lucide-plus" class="size-4" />
                </button>
              </div>
              <div v-if="tags.length" class="flex flex-wrap gap-2">
                <span
                  v-for="tag in tags"
                  :key="tag"
                  class="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-[var(--md-sys-color-tertiary-container)] pl-3 pr-1 text-xs font-medium text-[var(--md-sys-color-on-tertiary-container)]"
                >
                  <span class="min-w-0 break-all">#{{ tag }}</span>
                  <IconButton size="compact" variant="standard" :label="t('creator.editor.removeTag', { tag })" class="text-current" @click="removeTag(tag)">
                    <UIcon name="i-lucide-x" class="size-3" aria-hidden="true" />
                  </IconButton>
                </span>
              </div>
            </div>
          </aside>
        </div>
        <p v-if="formError" data-testid="editor-error" role="alert" class="flex items-start gap-2 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)]">
          <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />
          {{ formError }}
          <button v-if="topicLoadFailed" data-testid="editor-retry" type="button" class="shrink-0 underline" @click="loadTopic">
            {{ t('forum.retry') }}
          </button>
        </p>
      </section>
    </div>

    <footer data-testid="forum-editor-status-bar" class="sticky bottom-0 z-30 mt-6 min-h-16 border-t border-[var(--md-sys-color-surface-container-highest)] bg-[color:var(--md-sys-color-surface-container-lowest)]/95 px-3 py-3 [padding-bottom:max(.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-4">
      <div class="flex min-h-10 flex-wrap items-center justify-between gap-3">
        <span class="min-w-0 truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.editor.requiredHint') }}</span>
        <div class="flex items-center gap-2">
          <!-- 存草稿：新建或草稿编辑可用；已发布/待审/被驳回没有"退回草稿"语义 -->
          <button
            v-if="!structureLocked"
            data-testid="editor-save-draft"
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-50"
            :disabled="!canWrite"
            @click="saveDraft"
          >
            <UIcon :name="savingDraft ? 'i-lucide-loader-circle' : 'i-lucide-save'" class="size-4" :class="savingDraft ? 'animate-spin motion-reduce:animate-none' : ''" />
            {{ savingDraft ? t('forum.editor.savingDraft') : t('forum.editor.saveDraft') }}
          </button>
          <button
            data-testid="editor-submit"
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-50"
            :disabled="!canWrite"
            @click="submit"
          >
            <UIcon :name="submitting ? 'i-lucide-loader-circle' : 'i-lucide-send'" class="size-4" :class="submitting ? 'animate-spin motion-reduce:animate-none' : ''" />
            {{ submitLabel }}
          </button>
        </div>
      </div>
    </footer>
    <UnsavedChangesGuard :dirty="dirty" />
  </div>
</template>

<style scoped>
/* 与 CommonFieldsForm 相同的响应式布局策略：
   移动端按 order 单列排布（大块的正文编辑器放最后），lg 起主列 + 20rem 副列。 */
.forum-fields-layout {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.forum-fields-primary,
.forum-fields-secondary {
  display: contents;
}

.forum-field-title { order: 1; }
.forum-field-cover { order: 2; }
.forum-field-board { order: 3; }
.forum-field-type { order: 4; }
.forum-field-access { order: 5; }
.forum-field-topic { order: 6; }
.forum-field-tags { order: 7; }
.forum-field-body { order: 8; }
.forum-field-poll { order: 9; }

@media (min-width: 1024px) {
  .forum-fields-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20rem;
    align-items: start;
    gap: 1.25rem;
  }

  /* 列内的单列轨道必须能收窄：隐式 auto 轨道按内容最小宽度撑开，正文编辑器那排固定宽度的工具按钮
     会把主列撑出去压到副列上（1280 宽时压住 @ 等按钮），工具栏也就不会按设计横向滚动 */
  .forum-fields-primary,
  .forum-fields-secondary {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 1.25rem;
  }
}
</style>
