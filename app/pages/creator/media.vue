<script setup lang="ts">
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import CreatorMobileTabs from '../../components/creator/CreatorMobileTabs.vue'
import MediaAssetPreview from '../../components/content/editor/MediaAssetPreview.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import SearchField from '../../components/ui/SearchField.vue'
import UMdSelect from '../../components/ui/UMdSelect.vue'
import { useMediaLibrary } from '../../composables/media/useMediaLibrary'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import {
  MEDIA_BATCH_DELETE_LIMIT,
  MEDIA_KEYWORD_MAX_LENGTH,
  isMediaAssetProtected,
  type MediaAssetBatchDeleteResult,
  type MediaAssetKind,
  type MediaAssetStatus,
  type MediaAssetSummary
} from '../../features/media/model/asset'
import { BUSINESS_TIME_ZONE } from '../../utils/dateTime'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })
const { t, locale } = useI18n()
const feedback = useFeedback()
useSeo({ title: () => t('creator.mediaLibrary.title'), robots: 'noindex,nofollow' })
const library = useMediaLibrary()
const { items, kind, status, keyword, pending, mutating, error, nextCursor } = library
const kinds: MediaAssetKind[] = ['IMAGE', 'VIDEO', 'AUDIO', 'SUBTITLE', 'LYRICS', 'ARCHIVE', 'DOCUMENT', 'OTHER']
const statuses: MediaAssetStatus[] = ['READY', 'PROCESSING', 'UPLOADING', 'FAILED', 'QUARANTINED']
const kindOptions = computed(() => [{ value: '', label: t('creator.mediaLibrary.allTypes') }, ...kinds.map(value => ({ value, label: t(`creator.mediaAsset.kind.${value}`) }))])
const statusOptions = computed(() => statuses.map(value => ({ value, label: t(`creator.mediaLibrary.statuses.${value}`) })))
function changeKind(value: string) { kind.value = kinds.find(candidate => candidate === value) ?? '' }
function changeStatus(value: string) { status.value = statuses.find(candidate => candidate === value) ?? 'READY' }
const selected = ref<MediaAssetSummary | null>(null)
const action = ref<'rename' | 'delete'>('rename')
const filename = ref('')
const actionError = ref('')
const searchInput = ref('')
const bulkDeleteOpen = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null

function clearSearchTimer() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
}

function applyKeyword(raw: string) {
  clearSearchTimer()
  const normalized = raw.trim().slice(0, MEDIA_KEYWORD_MAX_LENGTH)
  if (normalized === keyword.value) return
  keyword.value = normalized
}

function onSearchInput(value: string) {
  searchInput.value = value
  clearSearchTimer()
  searchTimer = setTimeout(() => {
    applyKeyword(value)
  }, 300)
}

function onSearchSubmit(value: string) {
  searchInput.value = value
  applyKeyword(value)
}

function open(asset: MediaAssetSummary, nextAction: 'rename' | 'delete') {
  selected.value = asset
  action.value = nextAction
  filename.value = asset.originalFilename
  actionError.value = ''
}
function close() { if (!mutating.value) { selected.value = null; actionError.value = '' } }
function closeBulkDelete() { if (!mutating.value) bulkDeleteOpen.value = false }
watch(library.identity, () => { selected.value = null; bulkDeleteOpen.value = false; actionError.value = '' }, { flush: 'sync' })
async function confirm() {
  if (!selected.value || mutating.value) return
  actionError.value = ''
  try {
    const success = action.value === 'rename'
      ? await library.rename(selected.value.id, filename.value)
      : await library.remove(selected.value.id)
    if (success) selected.value = null
  } catch (failure) {
    actionError.value = failure instanceof Error ? failure.message : t(`creator.mediaLibrary.${action.value}Failed`)
  }
}

function formatFailureSummary(result: MediaAssetBatchDeleteResult): string {
  return result.failed
    .slice(0, 3)
    .map(item => t('creator.mediaLibrary.bulk.failureReasonItem', { id: item.id, reason: item.reason }))
    .join('; ')
}

function reportBulkDeleteResult(result: MediaAssetBatchDeleteResult) {
  const succeeded = result.succeeded.length
  const failed = result.failed.length
  if (failed === 0) {
    feedback.success(t('creator.mediaLibrary.bulk.allSucceeded', { succeeded }))
    return
  }
  const description = formatFailureSummary(result)
  if (succeeded > 0) {
    feedback.warning({
      title: t('creator.mediaLibrary.bulk.partialSuccessTitle', { succeeded, failed }),
      description
    })
    return
  }
  feedback.error({
    title: t('creator.mediaLibrary.bulk.allFailedTitle', { failed }),
    description
  })
}

async function confirmBulkDelete() {
  if (mutating.value || library.selectedCount.value === 0) return
  try {
    const result = await library.batchRemove()
    bulkDeleteOpen.value = false
    if (result) reportBulkDeleteResult(result)
  } catch (failure) {
    bulkDeleteOpen.value = false
    feedback.error(failure instanceof Error ? failure : t('creator.mediaLibrary.batchDeleteFailed'))
  }
}

function date(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: BUSINESS_TIME_ZONE }).format(new Date(value))
}

onBeforeUnmount(() => { clearSearchTimer() })
</script>

<template>
  <div data-testid="creator-media-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">
          {{ t('creator.mediaLibrary.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.mediaLibrary.description') }}
        </p>
      </div>
      <md-outlined-button :disabled="pending || mutating" @click="library.load()">
        {{ t('creator.mediaLibrary.refresh') }}
      </md-outlined-button>
    </header>
    <div class="grid gap-3 sm:grid-cols-3">
      <SearchField
        :model-value="searchInput"
        :placeholder="t('creator.mediaLibrary.searchPlaceholder')"
        :aria-label="t('creator.mediaLibrary.searchPlaceholder')"
        :maxlength="MEDIA_KEYWORD_MAX_LENGTH"
        :disabled="mutating"
        test-id="media-search-input"
        class="!max-w-none"
        @update:model-value="onSearchInput"
        @search="onSearchSubmit"
      />
      <UMdSelect :model-value="kind" :options="kindOptions" :label="t('creator.mediaLibrary.type')" :disabled="mutating" test-id="media-kind-filter" @update:model-value="changeKind" />
      <UMdSelect :model-value="status" :options="statusOptions" :label="t('creator.mediaLibrary.status')" :disabled="mutating" test-id="media-status-filter" @update:model-value="changeStatus" />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('creator.mediaLibrary.protectedHint') }}
      </p>
      <div v-if="items.length" class="flex items-center gap-2">
        <md-outlined-button
          data-testid="media-select-all-unused"
          :disabled="pending || mutating || library.selectableItems.value.length === 0 || undefined"
          @click="library.toggleSelectAllUnused()"
        >
          {{ library.allUnusedSelected.value ? t('creator.mediaLibrary.bulk.deselectAllUnused') : t('creator.mediaLibrary.bulk.selectAllUnused') }}
        </md-outlined-button>
      </div>
    </div>
    <LoadErrorState v-if="error" compact :message="t('creator.mediaLibrary.loadFailed')" :pending="pending" @retry="library.load(Boolean(items.length))" />
    <div :key="library.identity.value" class="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" :aria-busy="pending">
      <article v-for="asset in items" :key="asset.id" data-testid="media-library-item" :data-asset-id="asset.id" class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]">
        <MediaAssetPreview :asset="asset" defer compact />
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)]/40 px-3 py-2">
          <div class="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <md-checkbox
              :data-testid="`media-select-${asset.id}`"
              :checked="library.isSelected(asset.id)"
              :disabled="pending || mutating || isMediaAssetProtected(asset) || (!library.isSelected(asset.id) && library.selectedCount.value >= MEDIA_BATCH_DELETE_LIMIT) || undefined"
              :aria-label="t('creator.mediaLibrary.bulk.selectItem', { name: asset.originalFilename })"
              @change="library.toggleSelection(asset)"
            />
            <time :datetime="asset.createdAt">{{ date(asset.createdAt) }}</time>
            <span v-if="asset.inUse" class="ml-1">{{ t('creator.mediaLibrary.inUse') }}</span>
          </div>
          <div class="flex items-center">
            <md-text-button data-testid="media-rename" :disabled="pending || mutating" @click="open(asset, 'rename')">
              {{ t('creator.mediaLibrary.rename') }}
            </md-text-button>
            <md-text-button data-testid="media-delete" :disabled="pending || mutating || isMediaAssetProtected(asset)" @click="open(asset, 'delete')">
              {{ t('creator.mediaLibrary.delete') }}
            </md-text-button>
          </div>
        </div>
      </article>
    </div>
    <p v-if="pending" role="status" class="py-8 text-center text-sm">
      {{ t('common.loading') }}
    </p>
    <EmptyState v-else-if="!error && !items.length" plain data-testid="media-library-empty" icon="i-lucide-images" :message="t('creator.mediaLibrary.empty')" />
    <div v-if="nextCursor" class="text-center">
      <md-outlined-button data-testid="media-load-more" :disabled="pending || mutating" @click="library.load(true)">
        {{ t('creator.mediaLibrary.loadMore') }}
      </md-outlined-button>
    </div>
    <div
      v-if="library.selectedCount.value > 0"
      data-testid="media-bulk-bar"
      class="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container)] px-4 py-3 shadow-md"
    >
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <span data-testid="media-selected-count" class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ t('creator.mediaLibrary.bulk.selectedCount', { count: library.selectedCount.value }) }}
        </span>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.mediaLibrary.bulk.limitHint', { max: MEDIA_BATCH_DELETE_LIMIT }) }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="media-bulk-delete"
          :disabled="pending || mutating"
          class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-error-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] transition-opacity hover:opacity-90 disabled:opacity-50"
          @click="bulkDeleteOpen = true"
        >
          <UIcon name="i-lucide-trash-2" class="size-3.5" />
          {{ t('creator.mediaLibrary.bulk.deleteSelected') }}
        </button>
        <button
          type="button"
          data-testid="media-bulk-clear"
          :disabled="pending || mutating"
          class="inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-50"
          @click="library.clearSelection()"
        >
          {{ t('creator.mediaLibrary.bulk.clearSelection') }}
        </button>
      </div>
    </div>
    <ModalDialog :open="Boolean(selected)" :icon="action === 'rename' ? 'i-lucide-pencil' : 'i-lucide-trash-2'" :title="t(`creator.mediaLibrary.${action}`)" data-testid="media-manage-dialog" @close="close">
      <form id="media-manage-form" class="ui-dialog-form" @submit.prevent="confirm">
        <div v-if="action === 'rename'" class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('creator.mediaLibrary.filename') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="filename"
              type="text"
              maxlength="255"
              required
              :disabled="mutating"
              :placeholder="t('creator.mediaLibrary.filename')"
              data-testid="media-filename"
              class="ui-dialog-field__input"
              :aria-label="t('creator.mediaLibrary.filename')"
            >
          </label>
          <p class="ui-dialog-field__hint m-0">
            {{ t('creator.mediaLibrary.extensionHint') }}
          </p>
        </div>
        <p v-else class="ui-dialog-lead break-words">
          {{ t('creator.mediaLibrary.deleteConfirm', { name: selected?.originalFilename }) }}
        </p>
        <p v-if="actionError" role="alert" class="ui-dialog-error">
          {{ actionError }}
        </p>
      </form>
      <template #actions>
        <button type="button" :disabled="mutating" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="media-manage-confirm"
          :disabled="mutating || (action === 'rename' && !filename.trim())"
          :class="['ui-dialog-btn', action === 'delete' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          @click="confirm"
        >
          {{ mutating ? t('common.loading') : t(`creator.mediaLibrary.${action}`) }}
        </button>
      </template>
    </ModalDialog>
    <ModalDialog :open="bulkDeleteOpen" icon="i-lucide-trash-2" :title="t('creator.mediaLibrary.bulk.dialogTitle')" data-testid="media-bulk-delete-dialog" @close="closeBulkDelete">
      <p class="ui-dialog-lead">
        {{ t('creator.mediaLibrary.bulk.dialogMessage', { count: library.selectedCount.value }) }}
      </p>
      <template #actions>
        <button type="button" :disabled="mutating" class="ui-dialog-btn ui-dialog-btn--text" @click="closeBulkDelete">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="media-bulk-delete-confirm"
          :disabled="mutating"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmBulkDelete"
        >
          {{ mutating ? t('common.loading') : t('creator.mediaLibrary.bulk.dialogConfirm', { count: library.selectedCount.value }) }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
