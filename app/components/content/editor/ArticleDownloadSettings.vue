<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import UMdSelect from '../../UMdSelect.vue'
import MediaAssetField from './MediaAssetField.vue'
import type { ContentDraft } from '../../../features/content/model/content-draft'
import { DOWNLOAD_POLICIES, draftDownloadResources, isDownloadPolicy, type ContentDownloadSettings } from '../../../features/content/model/content-download-settings'
import type { MediaAssetFieldKind } from '../../../features/content/model/media-asset'

const props = defineProps<{ draft: ContentDraft }>()
const emit = defineEmits<{ 'update:settings': [value: ContentDownloadSettings] }>()
const { t } = useI18n()
const resources = computed(() => draftDownloadResources(props.draft))
const resourceCount = computed(() => resources.value.length + (props.draft.type === 'LITERATURE' ? 1 : 0))
const options = computed(() => DOWNLOAD_POLICIES.map(value => ({ value, label: t(`download.settings.policies.${value}`) })))
const adding = ref(false)
const attachmentKind = ref<MediaAssetFieldKind>('archive')
const kinds: MediaAssetFieldKind[] = ['archive', 'video', 'audio', 'image', 'subtitle', 'lyrics']
const kindOptions = computed(() => kinds.map(value => ({ value, label: t(`download.resource.${value}`) })))

function update(assetId: string, policy: string) {
  if (!isDownloadPolicy(policy)) return
  emit('update:settings', {
    resources: resources.value.map(item => ({ assetId: item.assetId, policy: item.assetId === assetId ? policy : item.policy, filename: item.filename })),
    ebookPolicy: props.draft.downloads?.ebookPolicy ?? 'ALLOW'
  })
}

function updateEbook(policy: string) {
  if (isDownloadPolicy(policy)) emit('update:settings', { resources: resources.value, ebookPolicy: policy })
}

function picked(asset: { id: string, originalFilename: string }) {
  if (!resources.value.some(item => item.assetId === asset.id)) {
    emit('update:settings', {
      resources: [...resources.value, { assetId: asset.id, policy: 'ALLOW', filename: asset.originalFilename }],
      ebookPolicy: props.draft.downloads?.ebookPolicy ?? 'ALLOW'
    })
  }
  adding.value = false
}

function remove(assetId: string) {
  emit('update:settings', { resources: resources.value.filter(item => item.assetId !== assetId), ebookPolicy: props.draft.downloads?.ebookPolicy ?? 'ALLOW' })
}
</script>

<template>
  <details data-testid="article-download-settings" class="download-settings rounded-lg border border-[var(--md-sys-color-outline-variant)]">
    <summary data-testid="download-settings-toggle" class="flex cursor-pointer list-none items-center gap-3 rounded-lg p-4 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
      <UIcon name="i-lucide-download" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
      <h2 class="min-w-0 flex-1 text-base font-semibold">{{ t('download.settings.title') }}</h2>
      <span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.settings.count', { count: resourceCount }) }}</span>
      <UIcon name="i-lucide-chevron-down" class="download-settings-chevron size-4 shrink-0" />
    </summary>
    <div class="space-y-4 px-4 pb-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="max-w-3xl text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.settings.description') }}</p>
        <button type="button" :aria-expanded="adding" class="inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]" @click="adding = !adding">
          <UIcon :name="adding ? 'i-lucide-x' : 'i-lucide-paperclip'" class="size-4" />{{ t(adding ? 'download.dialog.cancel' : 'download.settings.add') }}
        </button>
      </div>
      <div v-if="resourceCount" class="download-settings-grid">
        <div v-if="draft.type === 'LITERATURE'" class="min-w-0 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-3">
          <span class="mb-2 flex h-8 items-center text-sm font-medium">{{ t('download.groups.ebook') }}</span>
          <UMdSelect class="download-policy" :model-value="draft.downloads?.ebookPolicy ?? 'ALLOW'" :options="options" :label="t('download.settings.permissionFor', { name: t('download.groups.ebook') })" @update:model-value="updateEbook" />
        </div>
        <div v-for="resource in resources" :key="resource.assetId" class="min-w-0 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-3" :data-testid="`download-setting-${resource.assetId}`">
          <div class="mb-2 flex h-8 min-w-0 items-center gap-2">
            <span class="min-w-0 flex-1 truncate text-sm font-medium" :title="resource.filename || t('download.settings.unnamed', { id: resource.assetId })">{{ resource.filename || t('download.settings.unnamed', { id: resource.assetId }) }}</span>
            <button v-if="resource.attached" type="button" class="grid size-9 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :aria-label="t('download.settings.remove')" @click="remove(resource.assetId)"><UIcon name="i-lucide-x" class="size-4" /></button>
          </div>
          <UMdSelect class="download-policy" :model-value="resource.policy" :options="options" :label="t('download.settings.permissionFor', { name: resource.filename || t('download.settings.unnamed', { id: resource.assetId }) })" @update:model-value="update(resource.assetId, $event)" />
        </div>
      </div>
      <div v-if="adding" class="grid items-start gap-4 rounded-lg border border-[var(--md-sys-color-outline-variant)] p-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <UMdSelect v-model="attachmentKind" :options="kindOptions" :label="t('download.settings.fileType')" />
        <MediaAssetField model-value="" :kind="attachmentKind" layout="row" :label="t('download.settings.attachment')" test-id="download-attachment" @asset-picked="picked" />
      </div>
    </div>
  </details>
</template>

<style scoped>
.download-settings > summary::-webkit-details-marker { display: none; }
.download-settings[open] .download-settings-chevron { transform: rotate(180deg); }
.download-settings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: 0.75rem;
}
/* The file name is visible above; keep a distinct accessible name for every selector. */
.download-policy :deep(.md-select__label) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
