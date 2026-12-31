<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import UIcon from '../ui/UIcon.vue'
import type { CollectionFolder } from '../../features/content/api/collectionFolders'

const props = withDefaults(defineProps<{
  open: boolean
  articleTitle?: string
  folders: CollectionFolder[]
  currentFolderId?: string | null
  submitting?: boolean
}>(), {
  articleTitle: '',
  currentFolderId: null,
  submitting: false
})

const emit = defineEmits<{
  select: [folder: CollectionFolder]
  createFolder: []
  close: []
}>()

const { t } = useI18n()

const destinationFolders = computed(() => (
  props.currentFolderId
    ? props.folders.filter(folder => folder.id !== props.currentFolderId)
    : props.folders
))

const subtitle = computed(() => (
  props.articleTitle?.trim()
    ? t('collections.cardActions.moveDialogSubtitle', { title: props.articleTitle.trim() })
    : t('collections.cardActions.moveDialogSubtitleFallback')
))
</script>

<template>
  <ModalDialog
    :open="open"
    :title="t('collections.cardActions.moveDialogTitle')"
    icon="i-lucide-folder-input"
    max-width="26rem"
    closable
    :close-label="t('common.close')"
    data-testid="collection-move-dialog"
    @close="emit('close')"
  >
    <p class="mb-3 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
      {{ subtitle }}
    </p>

    <div
      v-if="destinationFolders.length === 0"
      data-testid="collection-move-empty"
      class="space-y-3 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-5 text-center"
    >
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('collections.cardActions.moveDialogEmpty') }}
      </p>
      <button
        type="button"
        data-testid="collection-move-create-folder"
        class="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-[var(--md-sys-color-outline)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-surface-container)]"
        @click="emit('createFolder')"
      >
        <UIcon name="i-lucide-folder-plus" class="size-3.5" />
        {{ t('collections.cardActions.moveDialogCreateFolder') }}
      </button>
    </div>

    <ul v-else data-testid="collection-move-list" class="space-y-2">
      <li v-for="folder in destinationFolders" :key="folder.id">
        <button
          type="button"
          :data-testid="`collection-move-target-${folder.id}`"
          :disabled="submitting"
          class="flex w-full items-center gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-left transition hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container)] disabled:cursor-not-allowed disabled:opacity-60"
          @click="emit('select', folder)"
        >
          <UIcon
            :name="folder.visibility === 'PRIVATE' ? 'i-lucide-lock' : 'i-lucide-globe'"
            class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ folder.name }}
              </span>
              <span
                v-if="folder.isDefault"
                class="shrink-0 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
              >
                {{ t('collections.defaultBadge') }}
              </span>
            </div>
            <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('collections.itemCount', { count: folder.itemCount }) }}
            </p>
          </div>
        </button>
      </li>
    </ul>

    <template #actions>
      <button
        type="button"
        class="ui-dialog-btn ui-dialog-btn--text"
        :disabled="submitting"
        @click="emit('close')"
      >
        {{ t('common.cancel') }}
      </button>
    </template>
  </ModalDialog>
</template>
