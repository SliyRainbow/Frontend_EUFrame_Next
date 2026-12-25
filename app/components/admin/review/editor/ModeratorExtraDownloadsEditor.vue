<script setup lang="ts">
/**
 * 审核员修订工作区 — 独立附加下载文件与小说整书导出权限单一真源面板：
 * - 主媒体及关联字幕/歌词的下载门槛已在上方各结构化卡片内就地配置，此处绝不重复罗列；
 * - 仅收纳不属于任何主媒体槽位的额外附赠下载包（写入 `content.article_download`）以及小说 EPUB/TXT 整书导出权限。
 */
import { computed, inject } from 'vue'
import { useI18n } from '#imports'
import ReviewEmptyState from '../ReviewEmptyState.vue'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import type { ContentArticleType } from '../../../../features/content/model/article'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import type { UploadCategoryKey } from '../../../../types/system'

export interface ModeratorExtraDownloadItem {
  assetId: string
  filename: string
  policy: DownloadPolicy
}

const UPLOAD_CATEGORIES: readonly UploadCategoryKey[] = ['archive', 'document', 'video', 'audio', 'image', 'subtitle', 'lyrics']

const props = withDefaults(defineProps<{
  articleType: ContentArticleType
  extraFiles: ModeratorExtraDownloadItem[]
  ebookPolicy: DownloadPolicy
  excludedAssetIds?: readonly string[]
  disabled?: boolean
}>(), {
  excludedAssetIds: () => [],
  disabled: false
})

const emit = defineEmits<{
  'update:extraFiles': [files: ModeratorExtraDownloadItem[]]
  'update:ebookPolicy': [policy: DownloadPolicy]
  'asset-uploaded': [asset: { assetId: string; filename: string }]
}>()

const SECTION = 'admin.content.review.moderatorEditor.downloads'
const { t } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)

const usedAssetIds = computed(() => [
  ...new Set([...props.excludedAssetIds, ...props.extraFiles.map(item => item.assetId)])
])

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function onEbookChange(event: Event) {
  const next = valueFromEvent(event)
  if (isDownloadPolicy(next)) emit('update:ebookPolicy', next)
}

function onExtraPolicyChange(assetId: string, event: Event) {
  const next = valueFromEvent(event)
  if (!isDownloadPolicy(next)) return
  emit('update:extraFiles', props.extraFiles.map(item => (
    item.assetId === assetId ? { ...item, policy: next } : item
  )))
}

function removeExtraFile(assetId: string) {
  emit('update:extraFiles', props.extraFiles.filter(item => item.assetId !== assetId))
}

function addExtraFile() {
  void pickAndUpload(UPLOAD_CATEGORIES, (uploaded) => {
    emit('asset-uploaded', uploaded)
    if (!usedAssetIds.value.includes(uploaded.assetId)) {
      emit('update:extraFiles', [
        ...props.extraFiles,
        { assetId: uploaded.assetId, filename: uploaded.filename, policy: 'ALLOW' }
      ])
    }
  })
}

function pickExtraFromLibrary() {
  mediaPicker?.pickMultiple({
    usedIds: usedAssetIds.value,
    title: t(`${SECTION}.heading`),
    onSelectMany: (picked) => {
      const existing = new Set(usedAssetIds.value)
      const additions: ModeratorExtraDownloadItem[] = []
      for (const item of picked) {
        emit('asset-uploaded', item)
        if (!existing.has(item.assetId)) {
          existing.add(item.assetId)
          additions.push({ assetId: item.assetId, filename: item.filename, policy: 'ALLOW' })
        }
      }
      if (additions.length) {
        emit('update:extraFiles', [...props.extraFiles, ...additions])
      }
    }
  })
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="editor-card" data-testid="review-download-editor">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <header class="editor-card__header">
      <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
        <span class="editor-card__badge"><UIcon name="i-lucide-download" class="size-4" /></span>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h3 class="min-w-0 flex-1">{{ t(`${SECTION}.${articleType === 'LITERATURE' ? 'literatureHeading' : 'heading'}`) }}</h3>
          <span v-if="extraFiles.length" class="count-pill">{{ extraFiles.length }}</span>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <md-filled-tonal-button
          v-if="mediaPicker"
          data-testid="review-download-add-library"
          :disabled="disabled || uploading || undefined"
          @click="pickExtraFromLibrary"
        >
          <UIcon slot="icon" name="i-lucide-library" class="size-4" />
          {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickAction') }}
        </md-filled-tonal-button>

        <md-outlined-button
          data-testid="review-download-add-file"
          :disabled="disabled || uploading || undefined"
          @click="addExtraFile"
        >
          <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
          {{ t(`${SECTION}.addExtra`) }}
        </md-outlined-button>
      </div>
    </header>

    <!-- 文学专属：整书电子书导出权限 -->
    <div v-if="articleType === 'LITERATURE'" class="ebook-row">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="extra-icon"><UIcon name="i-lucide-book-down" class="size-4" /></span>
        <div class="min-w-0">
          <strong class="block text-xs font-bold">{{ t('download.groups.ebook') }}</strong>
          <span class="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.ebookFormat`) }}</span>
        </div>
      </div>
      <md-outlined-select
        data-testid="review-download-ebook-policy"
        menu-positioning="fixed"
        :label="t('download.settings.permission')"
        :value="ebookPolicy"
        :disabled="disabled || undefined"
        @change="onEbookChange"
      >
        <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
          <div slot="headline">{{ opt.label }}</div>
        </md-select-option>
      </md-outlined-select>
    </div>

    <!-- 额外独立下载附件列表 -->
    <div v-if="extraFiles.length" class="extra-grid">
      <article
        v-for="item in extraFiles"
        :key="item.assetId"
        class="extra-item"
        :data-testid="`review-download-row-${item.assetId}`"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="extra-icon"><UIcon name="i-lucide-paperclip" class="size-4" /></span>
          <div class="min-w-0 flex-1">
            <strong class="block truncate text-xs font-semibold" :title="item.filename">{{ item.filename }}</strong>
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">#{{ item.assetId }}</span>
          </div>
          <md-icon-button
            type="button"
            :disabled="disabled || undefined"
            :aria-label="t('download.settings.remove')"
            @click="removeExtraFile(item.assetId)"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </md-icon-button>
        </div>

        <md-outlined-select
          :data-testid="`review-download-asset-${item.assetId}`"
          menu-positioning="fixed"
          :label="t('download.settings.permission')"
          :value="item.policy"
          :disabled="disabled || undefined"
          @change="onExtraPolicyChange(item.assetId, $event)"
        >
          <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
            <div slot="headline">{{ opt.label }}</div>
          </md-select-option>
        </md-outlined-select>
      </article>
    </div>
    <ReviewEmptyState
      v-else
      data-testid="review-download-empty"
      icon="i-lucide-package-open"
      :message="t(`${SECTION}.emptyExtra`)"
    />

    <p v-if="uploadMessage" class="upload-status" aria-live="polite">{{ uploadMessage }}</p>
  </section>
</template>

<style scoped>
.editor-card {
  display: grid;
  gap: 16px;
  padding: 20px 22px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.editor-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.editor-card__badge {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.editor-card__header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.count-pill {
  display: inline-flex;
  min-width: 22px;
  height: 20px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 7px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.ebook-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--md-sys-color-surface-container);
}

.extra-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: 10px;
}

.extra-item {
  display: grid;
  min-width: 0;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  background: var(--md-sys-color-surface-container);
}

.editor-card md-outlined-select {
  width: 100%;
  min-width: 0;
}

.extra-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent);
}

.upload-status {
  margin: 0;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 12px;
  font-weight: 500;
}

@media (max-width: 640px) {
  .ebook-row {
    grid-template-columns: 1fr;
  }
}
</style>
