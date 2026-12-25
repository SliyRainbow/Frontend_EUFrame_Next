<script setup lang="ts">
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import CreatorMobileTabs from '../../components/creator/CreatorMobileTabs.vue'
import MediaAssetPreview from '../../components/content/editor/MediaAssetPreview.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import UMdSelect from '../../components/ui/UMdSelect.vue'
import { useMediaLibrary } from '../../composables/media/useMediaLibrary'
import { useSeo } from '../../composables/ui/useSeo'
import type { MediaAssetKind, MediaAssetStatus, MediaAssetSummary } from '../../features/media/model/asset'
import { BUSINESS_TIME_ZONE } from '../../utils/dateTime'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })
const { t, locale } = useI18n()
useSeo({ title: () => t('creator.mediaLibrary.title'), robots: 'noindex,nofollow' })
const library = useMediaLibrary()
const { items, kind, status, pending, mutating, error, nextCursor } = library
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

function open(asset: MediaAssetSummary, nextAction: 'rename' | 'delete') {
  selected.value = asset
  action.value = nextAction
  filename.value = asset.originalFilename
  actionError.value = ''
}
function close() { if (!mutating.value) { selected.value = null; actionError.value = '' } }
watch(library.identity, () => { selected.value = null; actionError.value = '' }, { flush: 'sync' })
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
function date(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: BUSINESS_TIME_ZONE }).format(new Date(value))
}
</script>

<template>
  <div data-testid="creator-media-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">{{ t('creator.mediaLibrary.title') }}</h1>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.mediaLibrary.description') }}</p>
      </div>
      <md-outlined-button :disabled="pending || mutating" @click="library.load()">
        {{ t('creator.mediaLibrary.refresh') }}
      </md-outlined-button>
    </header>
    <div class="grid gap-3 sm:max-w-xl sm:grid-cols-2">
      <UMdSelect :model-value="kind" :options="kindOptions" :label="t('creator.mediaLibrary.type')" :disabled="mutating" test-id="media-kind-filter" @update:model-value="changeKind" />
      <UMdSelect :model-value="status" :options="statusOptions" :label="t('creator.mediaLibrary.status')" :disabled="mutating" test-id="media-status-filter" @update:model-value="changeStatus" />
    </div>
    <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.mediaLibrary.protectedHint') }}</p>
    <LoadErrorState v-if="error" compact :message="t('creator.mediaLibrary.loadFailed')" :pending="pending" @retry="library.load(Boolean(items.length))" />
    <div :key="library.identity.value" class="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" :aria-busy="pending">
      <article v-for="asset in items" :key="asset.id" data-testid="media-library-item" :data-asset-id="asset.id" class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]">
        <MediaAssetPreview :asset="asset" defer compact />
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)]/40 px-3 py-2">
          <div class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <time :datetime="asset.createdAt">{{ date(asset.createdAt) }}</time>
            <span v-if="asset.inUse" class="ml-2">{{ t('creator.mediaLibrary.inUse') }}</span>
          </div>
          <div class="flex items-center">
            <md-text-button data-testid="media-rename" :disabled="pending || mutating" @click="open(asset, 'rename')">{{ t('creator.mediaLibrary.rename') }}</md-text-button>
            <md-text-button data-testid="media-delete" :disabled="pending || mutating || asset.inUse || asset.status === 'PROCESSING' || asset.status === 'UPLOADING'" @click="open(asset, 'delete')">{{ t('creator.mediaLibrary.delete') }}</md-text-button>
          </div>
        </div>
      </article>
    </div>
    <p v-if="pending" role="status" class="py-8 text-center text-sm">{{ t('common.loading') }}</p>
    <EmptyState v-else-if="!error && !items.length" plain data-testid="media-library-empty" icon="i-lucide-images" :message="t('creator.mediaLibrary.empty')" />
    <div v-if="nextCursor" class="text-center">
      <md-outlined-button data-testid="media-load-more" :disabled="pending || mutating" @click="library.load(true)">{{ t('creator.mediaLibrary.loadMore') }}</md-outlined-button>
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
          <p class="ui-dialog-field__hint m-0">{{ t('creator.mediaLibrary.extensionHint') }}</p>
        </div>
        <p v-else class="ui-dialog-lead break-words">{{ t('creator.mediaLibrary.deleteConfirm', { name: selected?.originalFilename }) }}</p>
        <p v-if="actionError" role="alert" class="ui-dialog-error">{{ actionError }}</p>
      </form>
      <template #actions>
        <button type="button" :disabled="mutating" class="ui-dialog-btn ui-dialog-btn--text" @click="close">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="media-manage-confirm"
          :disabled="mutating || (action === 'rename' && !filename.trim())"
          :class="['ui-dialog-btn', action === 'delete' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          @click="confirm"
        >{{ mutating ? t('common.loading') : t(`creator.mediaLibrary.${action}`) }}</button>
      </template>
    </ModalDialog>
  </div>
</template>
