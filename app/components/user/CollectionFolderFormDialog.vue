<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import UIcon from '../ui/UIcon.vue'
import type { CollectionFolder, CollectionVisibility } from '../../features/content/api/collectionFolders'

const props = withDefaults(defineProps<{
  open: boolean
  mode: 'create' | 'edit'
  folder?: CollectionFolder | null
  submitting?: boolean
  errorMessage?: string | null
}>(), {
  folder: null,
  submitting: false,
  errorMessage: null
})

const emit = defineEmits<{
  close: []
  submit: [payload: { name: string; description: string; visibility: CollectionVisibility }]
}>()

const { t } = useI18n()

const name = ref('')
const description = ref('')
const visibility = ref<CollectionVisibility>('PUBLIC')
const localError = ref<string | null>(null)

const dialogTitle = computed(() => (
  props.mode === 'edit' ? t('collections.form.editTitle') : t('collections.form.createTitle')
))

const displayedError = computed(() => localError.value || props.errorMessage || null)

watch(
  () => [props.open, props.mode, props.folder] as const,
  ([open, mode, folder]) => {
    if (!open) return
    localError.value = null
    if (mode === 'edit' && folder) {
      name.value = folder.name
      description.value = folder.description ?? ''
      visibility.value = folder.visibility
    } else {
      name.value = ''
      description.value = ''
      visibility.value = 'PUBLIC'
    }
  },
  { immediate: true }
)

function handleSubmit() {
  if (props.submitting) return
  const trimmedName = name.value.trim()
  const trimmedDescription = description.value.trim()
  if (!trimmedName) {
    localError.value = t('collections.form.nameRequired')
    return
  }
  if (trimmedName.length > 100) {
    localError.value = t('collections.form.nameTooLong')
    return
  }
  if (trimmedDescription.length > 500) {
    localError.value = t('collections.form.descriptionTooLong')
    return
  }
  localError.value = null
  emit('submit', {
    name: trimmedName,
    description: trimmedDescription,
    visibility: visibility.value
  })
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="dialogTitle"
    :icon="mode === 'edit' ? 'i-lucide-pencil' : 'i-lucide-folder-plus'"
    max-width="28rem"
    closable
    :close-label="t('common.close')"
    data-testid="collection-folder-form-dialog"
    @close="emit('close')"
  >
    <form id="collection-folder-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div>
        <label class="mb-1.5 block text-xs font-semibold text-[var(--md-sys-color-on-surface)]" for="collection-folder-name-input">
          {{ t('collections.form.nameLabel') }}
        </label>
        <input
          id="collection-folder-name-input"
          v-model="name"
          type="text"
          maxlength="100"
          data-testid="collection-folder-form-name"
          :placeholder="t('collections.form.namePlaceholder')"
          class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
        >
      </div>

      <div>
        <label class="mb-1.5 block text-xs font-semibold text-[var(--md-sys-color-on-surface)]" for="collection-folder-description-input">
          {{ t('collections.form.descriptionLabel') }}
        </label>
        <textarea
          id="collection-folder-description-input"
          v-model="description"
          rows="3"
          maxlength="500"
          data-testid="collection-folder-form-description"
          :placeholder="t('collections.form.descriptionPlaceholder')"
          class="w-full resize-none rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
        />
      </div>

      <div>
        <span class="mb-1.5 block text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('collections.form.visibilityLabel') }}
        </span>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="collection-folder-form-visibility-PUBLIC"
            :aria-pressed="visibility === 'PUBLIC' ? 'true' : 'false'"
            class="flex items-start gap-2 rounded-2xl border p-3 text-left transition"
            :class="visibility === 'PUBLIC'
              ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
              : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container)]'"
            @click="visibility = 'PUBLIC'"
          >
            <UIcon name="i-lucide-globe" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="min-w-0">
              <span class="block text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                {{ t('collections.visibility.PUBLIC') }}
              </span>
              <span class="mt-0.5 block text-[0.6875rem] leading-4 text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('collections.form.visibilityPublicHint') }}
              </span>
            </span>
          </button>

          <button
            type="button"
            data-testid="collection-folder-form-visibility-PRIVATE"
            :aria-pressed="visibility === 'PRIVATE' ? 'true' : 'false'"
            class="flex items-start gap-2 rounded-2xl border p-3 text-left transition"
            :class="visibility === 'PRIVATE'
              ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
              : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container)]'"
            @click="visibility = 'PRIVATE'"
          >
            <UIcon name="i-lucide-lock" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="min-w-0">
              <span class="block text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                {{ t('collections.visibility.PRIVATE') }}
              </span>
              <span class="mt-0.5 block text-[0.6875rem] leading-4 text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('collections.form.visibilityPrivateHint') }}
              </span>
            </span>
          </button>
        </div>
      </div>

      <p
        v-if="displayedError"
        data-testid="collection-folder-form-error"
        role="alert"
        class="text-xs font-medium text-[var(--md-sys-color-error)]"
      >
        {{ displayedError }}
      </p>
    </form>

    <template #actions>
      <md-text-button type="button" :disabled="submitting || undefined" @click="emit('close')">
        {{ t('common.cancel') }}
      </md-text-button>
      <md-filled-button
        type="submit"
        form="collection-folder-form"
        data-testid="collection-folder-form-submit"
        :disabled="submitting || undefined"
      >
        {{ submitting
          ? t('collections.form.saving')
          : (mode === 'edit' ? t('collections.form.submitSave') : t('collections.form.submitCreate')) }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
