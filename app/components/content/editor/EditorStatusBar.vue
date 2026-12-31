<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ContentEditorAutosaveState } from '../../../composables/content/useContentEditor'
import type { ContentDraftStatus, ContentRevisionStatus } from '../../../features/content/model/draft'
import { formatBusinessTimestamp } from '../../../utils/dateTime'

const props = withDefaults(defineProps<{
  status: ContentDraftStatus
  /** 已发布作品修订稿的状态，没有修订稿时为 null */
  revisionStatus?: ContentRevisionStatus | null
  /** 提交按钮做的事因作品处境而异（送审、发布、提交修订……），由编辑器给出 */
  submitLabel?: string
  dirty: boolean
  saving: boolean
  submitting: boolean
  lastSavedAt?: string | null
  autosaveState?: ContentEditorAutosaveState
  disabled?: boolean
  previewDisabled?: boolean
  conflict?: boolean
  needsReload?: boolean
}>(), {
  revisionStatus: null,
  submitLabel: '',
  lastSavedAt: null,
  autosaveState: 'idle',
  disabled: false,
  previewDisabled: false,
  conflict: false,
  needsReload: false
})

const emit = defineEmits<{
  preview: []
  save: []
  submit: []
  reload: []
}>()

const { t, locale } = useI18n()

const formattedLastSavedAt = computed(() => {
  if (!props.lastSavedAt) return ''
  return formatBusinessTimestamp(props.lastSavedAt, {
    locale: locale.value,
    formatOptions: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    emptyFallback: ''
  })
})

const dirtyStateLabel = computed(() => {
  if (props.saving || props.autosaveState === 'saving') return t('creator.editor.autosave.saving')
  if (props.autosaveState === 'error' && props.dirty) return t('creator.editor.autosave.failed')
  return props.dirty ? t('creator.editor.unsaved') : t('creator.editor.saved')
})
</script>

<template>
  <footer data-testid="editor-status-bar" class="sticky bottom-0 z-30 mt-6 min-h-16 border-t border-[var(--md-sys-color-surface-container-highest)] bg-[color:var(--md-sys-color-surface-container-lowest)]/95 px-3 py-3 [padding-bottom:max(.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-4">
    <div v-if="conflict || needsReload" data-testid="editor-conflict" class="mb-3 flex flex-col gap-3 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)] sm:flex-row sm:items-center sm:justify-between">
      <span class="flex items-start gap-2"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0" />{{ t(needsReload ? 'creator.editor.savedNeedsReload' : 'creator.editor.conflict') }}</span>
      <button type="button" class="h-9 shrink-0 rounded-full bg-[var(--md-sys-color-error)] px-4 font-semibold text-[var(--md-sys-color-on-error)]" :disabled="disabled && !needsReload" @click="emit('reload')">
        {{ t('creator.actions.reload') }}
      </button>
    </div>
    <div class="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <div class="flex min-w-0 flex-wrap items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span class="inline-flex h-7 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 font-semibold text-[var(--md-sys-color-on-secondary-container)]">{{ t(`creator.status.${status}`) }}</span>
        <span v-if="revisionStatus" data-testid="editor-revision-status" class="inline-flex h-7 shrink-0 items-center rounded-full bg-[var(--md-sys-color-tertiary-container)] px-3 font-semibold text-[var(--md-sys-color-on-tertiary-container)]">{{ t(`creator.revisionStatus.${revisionStatus}`) }}</span>
        <span data-testid="editor-dirty-state" class="truncate">{{ dirtyStateLabel }}</span>
        <span v-if="formattedLastSavedAt" data-testid="editor-last-saved" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">· {{ t('creator.editor.autosave.lastSavedAt', { time: formattedLastSavedAt }) }}</span>
      </div>
      <div class="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
        <button data-testid="editor-preview" type="button" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container)] disabled:opacity-50 sm:flex-none" :disabled="previewDisabled" @click="emit('preview')">
          <UIcon name="i-lucide-eye" class="size-4" />
          {{ t('creator.actions.preview') }}
        </button>
        <button data-testid="editor-save" type="button" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-50 sm:flex-none" :disabled="disabled || saving || submitting" @click="emit('save')">
          <UIcon :name="saving ? 'i-lucide-loader-circle' : 'i-lucide-save'" class="size-4" :class="saving ? 'animate-spin motion-reduce:animate-none' : ''" />
          {{ saving ? t('creator.actions.saving') : t('creator.actions.save') }}
        </button>
        <button data-testid="editor-submit" type="button" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-50 sm:flex-none" :disabled="disabled || saving || submitting" @click="emit('submit')">
          <UIcon :name="submitting ? 'i-lucide-loader-circle' : 'i-lucide-send'" class="size-4" :class="submitting ? 'animate-spin motion-reduce:animate-none' : ''" />
          {{ submitting ? t('creator.actions.submitting') : submitLabel || t('creator.actions.submit') }}
        </button>
      </div>
    </div>
  </footer>
</template>
