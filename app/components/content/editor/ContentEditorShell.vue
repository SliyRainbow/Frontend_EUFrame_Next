<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, toRef } from 'vue'
import { useI18n } from '#imports'
import ArticleDownloadSettings from './ArticleDownloadSettings.vue'
import CommonFieldsForm from './CommonFieldsForm.vue'
import EditorStatusBar from './EditorStatusBar.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import UnsavedChangesGuard from '../../ui/UnsavedChangesGuard.vue'
import type { ContentDraft } from '../../../features/content/model/draft'
import {
  draftDownloadResources,
  updateAssetDownloadPolicy,
  updateBatchAssetDownloadPolicies,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import { CONTENT_TYPE_ICONS } from '../../../features/content/presentation/typeIcons'
import { useContentEditor, type UseContentEditorOptions } from '../../../composables/content/useContentEditor'
import { useSiteSettings } from '../../../composables/system/useSiteSettings'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import { resolveErrorMessage } from '../../../utils/errorMessage'

const ContentDraftPreviewDialog = defineAsyncComponent(() => import('./ContentDraftPreviewDialog.vue'))
const GalleryImageEditor = defineAsyncComponent(() => import('./GalleryImageEditor.vue'))
const GameContentEditor = defineAsyncComponent(() => import('./GameContentEditor.vue'))
const LiteratureChaptersEditor = defineAsyncComponent(() => import('./LiteratureChaptersEditor.vue'))
const MusicTrackEditor = defineAsyncComponent(() => import('./MusicTrackEditor.vue'))
const VideoEpisodeEditor = defineAsyncComponent(() => import('./VideoEpisodeEditor.vue'))

const props = defineProps<{
  initialDraft: ContentDraft
  serviceOverrides?: Partial<UseContentEditorOptions>
}>()

const emit = defineEmits<{
  saved: [articleId: string]
  submitted: [articleId: string]
}>()

const { t, locale } = useI18n()
const initialDraft = toRef(props, 'initialDraft')
const siteSettings = useSiteSettings()
const linkHosts = computed(() => siteSettings.settings.value.content.downloadLinkHosts)
const reviewRequired = computed(() => siteSettings.settings.value.content.requireReviewBeforePublish)
const commonImagesPending = ref(false)
const chapterImagesPending = ref(false)
const inlineUploadsPending = computed(() => commonImagesPending.value || chapterImagesPending.value)
const editor = useContentEditor({
  initialDraft: initialDraft.value,
  validationContext: () => ({ linkHosts: linkHosts.value }),
  canAutosave: () => !inlineUploadsPending.value,
  ...props.serviceOverrides
})
const draft = editor.draft
const dirty = editor.dirty
const hasPendingDirtyCheck = editor.hasPendingDirtyCheck
const saving = editor.saving
const submitting = editor.submitting
const reloading = editor.reloading
const discarding = editor.discarding
const busy = editor.busy
const formLocked = computed(() => submitting.value || reloading.value || discarding.value)
const needsReload = editor.needsReload
const error = editor.error
const conflict = editor.conflict
const validationIssues = editor.validationIssues
const lastSavedAt = editor.lastSavedAt
const autosaveState = editor.autosaveState
const recoverableDraft = editor.recoverableDraft
const galleryEditor = ref<InstanceType<typeof GalleryImageEditor> | null>(null)
const confirmingDiscard = ref(false)
const previewOpen = ref(false)
const recoveryMessage = computed(() => {
  if (!recoverableDraft.value) return ''
  const formattedTime = formatBusinessTimestamp(recoverableDraft.value.savedAt, {
    locale: locale.value,
    preset: 'dateTime',
    emptyFallback: ''
  })
  return formattedTime
    ? t('creator.editor.recovery.message', { time: formattedTime })
    : t('creator.editor.recovery.messageFallback')
})
const errorMessage = computed(() => {
  if (validationIssues.value.length) return t('creator.validation.formInvalid')
  return error.value ? resolveErrorMessage(error.value, t, 'creator.validation.formInvalid') : ''
})

const published = computed(() => draft.value.status === 'PUBLISHED')

/**
 * 作品此刻的处境：已发布的作品改的是修订稿（线上版本留给读者），退回的原因要让作者看到，
 * 审核中的作品保存草稿就撤回了审核。
 */
const notice = computed<{ tone: 'info' | 'error', text: string, discard: boolean } | null>(() => {
  const { status, review } = draft.value
  const revision = review.revision
  if (status === 'PUBLISHED') {
    if (revision?.status === 'REJECTED') {
      return { tone: 'error', text: t('creator.editor.notice.revisionRejected', { reason: revision.rejectionReason ?? '' }), discard: true }
    }
    if (revision) return { tone: 'info', text: t(`creator.editor.notice.revision${revision.status === 'IN_REVIEW' ? 'InReview' : 'Draft'}`), discard: true }
    return { tone: 'info', text: t(reviewRequired.value ? 'creator.editor.notice.publishedReview' : 'creator.editor.notice.publishedDirect'), discard: false }
  }
  if (status === 'REJECTED') return { tone: 'error', text: t('creator.editor.notice.rejected', { reason: review.rejectionReason ?? '' }), discard: false }
  if (status === 'IN_REVIEW') return { tone: 'info', text: t('creator.editor.notice.inReview'), discard: false }
  return null
})

/** 提交按钮做的是哪件事：送审、直接发布、提交修订稿、直接更新线上内容 */
const submitLabel = computed(() => {
  if (published.value) return t(reviewRequired.value ? 'creator.actions.submitRevision' : 'creator.actions.applyRevision')
  return t(reviewRequired.value ? 'creator.actions.submit' : 'creator.actions.publish')
})

async function save() {
  try {
    const result = await editor.save()
    emit('saved', result.articleId)
  } catch {
    // Inline status below keeps the editor context intact.
  }
}

async function submit() {
  try {
    const result = await editor.submit()
    emit('submitted', result.articleId)
  } catch {
    // Inline status below keeps the editor context intact.
  }
}

async function reload() {
  try {
    await editor.reload()
  } catch {
    // The same inline status reports reload failures.
  }
}

async function discardRevision() {
  confirmingDiscard.value = false
  try {
    await editor.discardRevision()
  } catch {
    // 同一个提示条报告失败，冲突时状态栏提示载入最新版本
  }
}

function setAssetDownloadPolicy(assetId: string, policy: DownloadPolicy) {
  draft.value.downloads = updateAssetDownloadPolicy(draft.value, assetId, policy)
}

function setBatchAssetDownloadPolicies(assetIds: string[], policy: DownloadPolicy) {
  draft.value.downloads = updateBatchAssetDownloadPolicies(draft.value, assetIds, policy)
}

function setEbookDownloadPolicy(ebookPolicy: DownloadPolicy) {
  draft.value.downloads = {
    resources: draftDownloadResources(draft.value),
    ebookPolicy
  }
}

function restoreRecoveryDraft() {
  editor.restoreRecoveryDraft()
}

function discardRecoveryDraft() {
  editor.discardRecoveryDraft()
}

function handleKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!busy.value && !needsReload.value && !inlineUploadsPending.value) {
      void save()
    }
  }
}

function handlePagehide() {
  editor.flushLocalBackup()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('pagehide', handlePagehide)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('pagehide', handlePagehide)
})
</script>

<template>
  <div data-testid="content-editor-shell" class="mx-auto w-full max-w-[96rem] pb-2 text-[var(--md-sys-color-on-surface)]">
    <div class="mb-5 flex min-h-14 items-center gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
        <UIcon :name="CONTENT_TYPE_ICONS[draft.type]" class="size-5" />
      </span>
      <div class="min-w-0">
        <h1 class="truncate text-xl font-bold">
          {{ draft.id ? t('creator.editor.editTitle') : t('creator.editor.newTitle') }}
        </h1>
        <p class="truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`creator.types.${draft.type}.description`) }}
        </p>
      </div>
    </div>

    <div
      v-if="notice"
      data-testid="editor-review-notice"
      :role="notice.tone === 'error' ? 'alert' : 'status'"
      class="mb-4 flex flex-wrap items-start gap-2 rounded-lg p-3 text-sm"
      :class="notice.tone === 'error'
        ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
        : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'"
    >
      <UIcon :name="notice.tone === 'error' ? 'i-lucide-circle-alert' : 'i-lucide-info'" class="mt-0.5 size-4 shrink-0" />
      <span class="min-w-0 flex-1 whitespace-pre-line break-words">{{ notice.text }}</span>
      <button v-if="notice.discard" type="button" data-testid="editor-discard-revision" class="h-8 shrink-0 rounded-full px-3 font-semibold hover:bg-black/5 disabled:opacity-50" :disabled="busy" @click="confirmingDiscard = true">
        {{ discarding ? t('creator.editor.notice.discarding') : t('creator.editor.notice.discardRevision') }}
      </button>
    </div>

    <div
      v-if="recoverableDraft"
      data-testid="editor-recovery-banner"
      role="status"
      class="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--md-sys-color-secondary-container)] p-3 text-sm text-[var(--md-sys-color-on-secondary-container)]"
    >
      <UIcon name="i-lucide-history" class="size-4 shrink-0" />
      <span class="min-w-0 flex-1 break-words">{{ recoveryMessage }}</span>
      <div class="flex shrink-0 items-center gap-2">
        <button type="button" data-testid="editor-recovery-discard" class="h-8 rounded-full px-3 font-semibold hover:bg-black/5 disabled:opacity-50" :disabled="busy" @click="discardRecoveryDraft">
          {{ t('creator.editor.recovery.discard') }}
        </button>
        <button type="button" data-testid="editor-recovery-restore" class="h-8 rounded-full bg-[var(--md-sys-color-primary)] px-3 font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-50" :disabled="busy" @click="restoreRecoveryDraft">
          {{ t('creator.editor.recovery.restore') }}
        </button>
      </div>
    </div>

    <div class="space-y-8 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-6">
      <fieldset class="min-w-0 space-y-8" :disabled="formLocked" :inert="formLocked">
        <CommonFieldsForm
          v-model:title="draft.title"
          v-model:summary="draft.summary"
          v-model:body-html="draft.bodyHtml"
          v-model:cover-asset-id="draft.coverAssetId"
          v-model:tags="draft.tags"
          v-model:taxonomy-term-ids="draft.taxonomyTermIds"
          v-model:rating="draft.rating"
          v-model:visibility="draft.visibility"
          :type="draft.type"
          :issues="validationIssues"
          @body-image-files="galleryEditor?.addFiles($event, 'description')"
          @images-pending="commonImagesPending = $event"
        />

        <div class="h-px bg-[var(--md-sys-color-surface-container-highest)]" />

        <VideoEpisodeEditor
          v-if="draft.type === 'VIDEO'"
          v-model:episodes="draft.video.episodes"
          :issues="validationIssues"
          :download-settings="draft.downloads"
          @update:download-policy="setAssetDownloadPolicy"
        />
        <MusicTrackEditor
          v-else-if="draft.type === 'MUSIC'"
          v-model:album-title="draft.music.albumTitle"
          v-model:album-artist="draft.music.albumArtist"
          v-model:release-date="draft.music.releaseDate"
          v-model:tracks="draft.music.tracks"
          :download-settings="draft.downloads"
          @update:download-policy="setAssetDownloadPolicy"
        />
        <GalleryImageEditor
          v-else-if="draft.type === 'GALLERY'"
          ref="galleryEditor"
          v-model:images="draft.gallery.images"
          v-model:layout="draft.gallery.layout"
          v-model:cover-asset-id="draft.coverAssetId"
          :issues="validationIssues"
          :download-settings="draft.downloads"
          @update:download-policy="setAssetDownloadPolicy"
          @update:batch-download-policy="setBatchAssetDownloadPolicies"
        />
        <GameContentEditor
          v-else-if="draft.type === 'GAME'"
          v-model:developer="draft.game.developer"
          v-model:engine="draft.game.engine"
          v-model:release-date="draft.game.releaseDate"
          v-model:media="draft.game.media"
          v-model:cover-asset-id="draft.coverAssetId"
          v-model:releases="draft.game.releases"
          :issues="validationIssues"
          :link-hosts="linkHosts"
          :download-settings="draft.downloads"
          @update:download-policy="setAssetDownloadPolicy"
        />
        <LiteratureChaptersEditor
          v-else-if="draft.type === 'LITERATURE'"
          v-model:chapters="draft.literature.chapters"
          :article-id="draft.id"
          :issues="validationIssues"
          :published="published"
          :ebook-policy="draft.downloads?.ebookPolicy ?? 'ALLOW'"
          @update:ebook-policy="setEbookDownloadPolicy"
          @images-pending="chapterImagesPending = $event"
        />

        <div class="h-px bg-[var(--md-sys-color-surface-container-highest)]" />

        <ArticleDownloadSettings :draft="draft" @update:settings="draft.downloads = $event" />
      </fieldset>

      <p v-if="errorMessage && !conflict && !needsReload" data-testid="editor-error" role="alert" class="flex items-start gap-2 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)]">
        <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />
        {{ errorMessage }}
      </p>
    </div>

    <EditorStatusBar
      :status="draft.status"
      :revision-status="draft.review.revision?.status ?? null"
      :submit-label="submitLabel"
      :dirty="dirty"
      :saving="saving"
      :submitting="submitting"
      :last-saved-at="lastSavedAt"
      :autosave-state="autosaveState"
      :disabled="reloading || discarding || needsReload || inlineUploadsPending"
      :preview-disabled="formLocked"
      :needs-reload="needsReload"
      :conflict="Boolean(conflict)"
      @preview="previewOpen = true"
      @save="save"
      @submit="submit"
      @reload="reload"
    />

    <ContentDraftPreviewDialog v-if="previewOpen" :open="previewOpen" :draft="draft" @close="previewOpen = false" />

    <ModalDialog :open="confirmingDiscard" data-testid="editor-discard-dialog" icon="i-lucide-undo-2" :title="t('creator.editor.notice.confirmDiscardTitle')" @close="confirmingDiscard = false">
      <p class="ui-dialog-lead">
        {{ t('creator.editor.notice.confirmDiscard') }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirmingDiscard = false">
          {{ t('creator.editor.notice.cancel') }}
        </button>
        <button type="button" data-testid="editor-discard-confirm" class="ui-dialog-btn ui-dialog-btn--danger" @click="discardRevision">
          {{ t('creator.editor.notice.confirmDiscardAction') }}
        </button>
      </template>
    </ModalDialog>
    <UnsavedChangesGuard :dirty="dirty || hasPendingDirtyCheck" :check-dirty="editor.flushDirtyCheck" />
  </div>
</template>
