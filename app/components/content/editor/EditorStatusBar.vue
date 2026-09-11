<script setup lang="ts">
import { useI18n } from '#imports'
import type { ContentDraftStatus } from '../../../features/content/model/content-draft'

withDefaults(defineProps<{
  status: ContentDraftStatus
  dirty: boolean
  saving: boolean
  submitting: boolean
  disabled?: boolean
  conflict?: boolean
}>(), {
  disabled: false,
  conflict: false
})

const emit = defineEmits<{
  save: []
  submit: []
  reload: []
}>()

const { t } = useI18n()
</script>

<template>
  <footer data-testid="editor-status-bar" class="sticky bottom-0 z-30 mt-6 min-h-16 border-t border-[var(--md-sys-color-surface-container-highest)] bg-[color:var(--md-sys-color-surface-container-lowest)]/95 px-3 py-3 [padding-bottom:max(.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-4">
    <div v-if="conflict" data-testid="editor-conflict" class="mb-3 flex flex-col gap-3 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)] sm:flex-row sm:items-center sm:justify-between">
      <span class="flex items-start gap-2"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0" />{{ t('creator.editor.conflict') }}</span>
      <button type="button" class="h-9 shrink-0 rounded-full bg-[var(--md-sys-color-error)] px-4 font-semibold text-[var(--md-sys-color-on-error)]" @click="emit('reload')">{{ t('creator.actions.reload') }}</button>
    </div>
    <div class="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <div class="flex min-w-0 items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span class="inline-flex h-7 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 font-semibold text-[var(--md-sys-color-on-secondary-container)]">{{ t(`creator.status.${status}`) }}</span>
        <span data-testid="editor-dirty-state" class="truncate">{{ dirty ? t('creator.editor.unsaved') : t('creator.editor.saved') }}</span>
      </div>
      <div class="flex w-full items-center justify-end gap-2 sm:w-auto">
        <button data-testid="editor-save" type="button" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-50 sm:flex-none" :disabled="disabled || saving || submitting" @click="emit('save')">
          <UIcon :name="saving ? 'i-lucide-loader-circle' : 'i-lucide-save'" class="size-4" :class="saving ? 'animate-spin motion-reduce:animate-none' : ''" />
          {{ saving ? t('creator.actions.saving') : t('creator.actions.save') }}
        </button>
        <button data-testid="editor-submit" type="button" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-50 sm:flex-none" :disabled="disabled || saving || submitting" @click="emit('submit')">
          <UIcon :name="submitting ? 'i-lucide-loader-circle' : 'i-lucide-send'" class="size-4" :class="submitting ? 'animate-spin motion-reduce:animate-none' : ''" />
          {{ submitting ? t('creator.actions.submitting') : t('creator.actions.submit') }}
        </button>
      </div>
    </div>
  </footer>
</template>
