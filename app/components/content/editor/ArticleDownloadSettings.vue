<script setup lang="ts">
/**
 * 作品底部独立附加下载文件编辑器（全五类作品通用）。
 *
 * 职责边界：
 * - 结构化主媒体（视频分集/字幕、音乐曲目/歌词、游戏版本安装包、图集图片、小说电子书）均在其所属卡片内就地配置下载条件；
 * - 本组件专注承载不属于主媒体槽位的额外附件（如游戏攻略 PDF、视频工程包、专辑设定集等，`attached: true`），
 *   并在增删改独立附件时无损保留上方结构化媒体的下载权限映射。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import UMdSelect from '../../ui/UMdSelect.vue'
import MediaAssetField from './MediaAssetField.vue'
import type { ContentDraft } from '../../../features/content/model/draft'
import {
  DOWNLOAD_POLICIES,
  draftDownloadResources,
  extraDownloadAttachments,
  isDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import type { MediaAssetFieldKind } from '../../../features/media/model/asset'

const props = defineProps<{ draft: ContentDraft }>()
const emit = defineEmits<{ 'update:settings': [value: ContentDownloadSettings] }>()

const { t } = useI18n()
const allResources = computed(() => draftDownloadResources(props.draft))
const attachments = computed(() => extraDownloadAttachments(props.draft))
const options = computed(() => DOWNLOAD_POLICIES.map(value => ({ value, label: t(`download.settings.policies.${value}`) })))

const adding = ref(false)
const attachmentKind = ref<MediaAssetFieldKind>('archive')
const initialPolicy = ref<DownloadPolicy>('ALLOW')
const kinds: MediaAssetFieldKind[] = ['archive', 'document', 'video', 'audio', 'image', 'subtitle', 'lyrics']
const kindOptions = computed(() => kinds.map(value => ({ value, label: t(`download.resource.${value}`) })))

function emitResources(nextAttachments: Array<{ assetId: string, policy: DownloadPolicy, filename?: string }>) {
  const structured = allResources.value
    .filter(item => !item.attached)
    .map(item => ({ ...item, attached: false }))
  const attached = nextAttachments.map(item => ({ ...item, attached: true }))
  emit('update:settings', {
    resources: [...structured, ...attached],
    ebookPolicy: props.draft.downloads?.ebookPolicy ?? 'ALLOW'
  })
}

function update(assetId: string, policy: string) {
  if (!isDownloadPolicy(policy)) return
  emitResources(attachments.value.map(item => (
    item.assetId === assetId ? { ...item, policy } : item
  )))
}

function onInitialPolicyChange(next: string) {
  if (isDownloadPolicy(next)) initialPolicy.value = next
}

function picked(asset: { id: string, originalFilename: string }) {
  if (allResources.value.some(item => item.assetId === asset.id)) {
    adding.value = false
    return
  }
  emitResources([
    ...attachments.value,
    { assetId: asset.id, policy: initialPolicy.value, filename: asset.originalFilename }
  ])
  adding.value = false
}

function remove(assetId: string) {
  emitResources(attachments.value.filter(item => item.assetId !== assetId))
}
</script>

<template>
  <section data-testid="article-download-settings" class="space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <UIcon name="i-lucide-paperclip" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
          <h2 class="text-base font-semibold">
            {{ t('download.settings.extraTitle') }}
          </h2>
          <span
            v-if="attachments.length"
            class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] tabular-nums"
          >
            {{ attachments.length }}
          </span>
        </div>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('download.settings.extraDescription') }}
        </p>
      </div>

      <button
        data-testid="download-attachment-toggle"
        type="button"
        :aria-expanded="adding"
        class="inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors"
        :class="adding
          ? 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]'
          : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'"
        @click="adding = !adding"
      >
        <UIcon :name="adding ? 'i-lucide-x' : 'i-lucide-plus'" class="size-4" />
        {{ t(adding ? 'download.dialog.cancel' : 'download.settings.add') }}
      </button>
    </header>

    <div
      v-if="adding"
      data-testid="download-attachment-form"
      class="grid items-start gap-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-low)] p-3.5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]"
    >
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <UMdSelect
          v-model="attachmentKind"
          size="sm"
          :options="kindOptions"
          :label="t('download.settings.fileType')"
          test-id="download-attachment-kind"
        />
        <UMdSelect
          size="sm"
          :model-value="initialPolicy"
          :options="options"
          :label="t('download.settings.permission')"
          test-id="download-attachment-initial-policy"
          @update:model-value="onInitialPolicyChange"
        />
      </div>
      <MediaAssetField
        model-value=""
        :kind="attachmentKind"
        layout="row"
        :label="t('download.settings.attachment')"
        test-id="download-attachment"
        @asset-picked="picked"
      />
    </div>

    <div v-if="attachments.length" class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div
        v-for="resource in attachments"
        :key="resource.assetId"
        :data-testid="`download-setting-${resource.assetId}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2.5">
          <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-primary)]">
            <UIcon name="i-lucide-file-down" class="size-4" />
          </span>
          <span
            class="min-w-0 flex-1 truncate text-sm font-medium"
            :title="resource.filename || t('download.settings.unnamed', { id: resource.assetId })"
          >
            {{ resource.filename || t('download.settings.unnamed', { id: resource.assetId }) }}
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <div class="w-40 sm:w-44">
            <UMdSelect
              size="sm"
              :model-value="resource.policy"
              :options="options"
              :aria-label="t('download.settings.permissionFor', { name: resource.filename || t('download.settings.unnamed', { id: resource.assetId }) })"
              :test-id="`download-policy-${resource.assetId}`"
              @update:model-value="update(resource.assetId, $event)"
            />
          </div>
          <button
            type="button"
            :data-testid="`download-remove-${resource.assetId}`"
            class="grid size-9 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]"
            :title="t('download.settings.remove')"
            :aria-label="t('download.settings.remove')"
            @click="remove(resource.assetId)"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
