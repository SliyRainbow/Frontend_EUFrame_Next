<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from '#imports'
import CommonFieldsForm from './CommonFieldsForm.vue'
import EditorStatusBar from './EditorStatusBar.vue'
import MusicTrackEditor from './MusicTrackEditor.vue'
import VideoEpisodeEditor from './VideoEpisodeEditor.vue'
import type { ContentDraft } from '../../../features/content/model/content-draft'
import { useContentEditor, type UseContentEditorOptions } from '../../../composables/content/useContentEditor'

const props = defineProps<{
  initialDraft: ContentDraft
  serviceOverrides?: Partial<UseContentEditorOptions>
}>()

const emit = defineEmits<{
  saved: [articleId: string]
  submitted: [articleId: string]
}>()

const { t } = useI18n()
const initialDraft = toRef(props, 'initialDraft')
const editor = useContentEditor({ initialDraft: initialDraft.value, ...props.serviceOverrides })
const draft = editor.draft
const dirty = editor.dirty
const saving = editor.saving
const submitting = editor.submitting
const reloading = editor.reloading
const error = editor.error
const conflict = editor.conflict
const validationIssues = editor.validationIssues
const errorMessage = computed(() => {
  if (validationIssues.value.length) return t('creator.validation.formInvalid')
  if (error.value instanceof Error) return error.value.message
  return error.value ? String(error.value) : ''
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
</script>

<template>
  <div data-testid="content-editor-shell" class="mx-auto w-full max-w-[96rem] pb-2 text-[var(--md-sys-color-on-surface)]">
    <div class="mb-5 flex min-h-14 items-center gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
        <UIcon :name="draft.type === 'VIDEO' ? 'i-lucide-video' : 'i-lucide-music-2'" class="size-5" />
      </span>
      <div class="min-w-0">
        <h1 class="truncate text-xl font-bold">{{ draft.id ? t('creator.editor.editTitle') : t('creator.editor.newTitle') }}</h1>
        <p class="truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.types.${draft.type}.description`) }}</p>
      </div>
    </div>

    <main class="space-y-8 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-6">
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
      />

      <div class="h-px bg-[var(--md-sys-color-surface-container-highest)]" />

      <VideoEpisodeEditor v-if="draft.type === 'VIDEO'" v-model:episodes="draft.video.episodes" />
      <MusicTrackEditor
        v-else
        v-model:album-title="draft.music.albumTitle"
        v-model:album-artist="draft.music.albumArtist"
        v-model:release-date="draft.music.releaseDate"
        v-model:tracks="draft.music.tracks"
      />

      <p v-if="errorMessage && !conflict" data-testid="editor-error" role="alert" class="flex items-start gap-2 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)]">
        <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />
        {{ errorMessage }}
      </p>
    </main>

    <EditorStatusBar
      :status="draft.status"
      :dirty="dirty"
      :saving="saving"
      :submitting="submitting"
      :disabled="reloading"
      :conflict="Boolean(conflict)"
      @save="save"
      @submit="submit"
      @reload="reload"
    />
  </div>
</template>
