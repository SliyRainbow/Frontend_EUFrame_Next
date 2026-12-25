<script setup lang="ts">
/**
 * 审核员修订工作区 — 图集图片与下载权限结构化编辑器：
 * - 按展示顺序逐张呈现缩略图、图片标题与图注，就地完成替换图片、调整顺序、移除违规单图（至少保留 1 张）及单图/批量下载门槛设置。
 */
import { computed, inject, ref } from 'vue'
import { useI18n } from '#imports'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import { createGalleryImage, type GalleryImageDraft } from '../../../../features/content/model/galleryDraft'

const props = withDefaults(defineProps<{
  images: GalleryImageDraft[]
  policies: Record<string, DownloadPolicy>
  assetNames: Record<string, string>
  previewUrls: Record<string, string>
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:images': [images: GalleryImageDraft[]]
  'update:policy': [assetId: string, policy: DownloadPolicy]
  'batch-policy': [assetIds: string[], policy: DownloadPolicy]
  'asset-uploaded': [asset: { assetId: string; filename: string; previewUrl?: string }]
}>()

const SECTION = 'admin.content.review.moderatorEditor.galleryImages'
const DOWNLOAD_EDITOR = 'admin.content.review.downloadEditor'
const { t } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)

const batchPolicy = ref<DownloadPolicy>('ALLOW')
const brokenThumbs = ref<Record<string, boolean>>({})

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

function policyOf(assetId: string): DownloadPolicy {
  return (assetId && props.policies[assetId]) || 'ALLOW'
}

function setPolicy(assetId: string, event: Event) {
  const next = valueFromEvent(event)
  if (assetId && isDownloadPolicy(next)) {
    emit('update:policy', assetId, next)
  }
}

function applyBatch() {
  const ids = props.images.map(item => item.assetId).filter(Boolean)
  if (ids.length) emit('batch-policy', ids, batchPolicy.value)
}

function assetLabel(assetId: string): string {
  if (!assetId) return '—'
  return props.assetNames[assetId] || `#${assetId}`
}

function thumbUrl(assetId: string): string {
  if (!assetId || brokenThumbs.value[assetId]) return ''
  return props.previewUrls[assetId] || `/api/v1/media/${encodeURIComponent(assetId)}/content`
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function updateImage(index: number, patch: Partial<GalleryImageDraft>) {
  emit('update:images', props.images.map((img, idx) => idx === index ? { ...img, ...patch } : img))
}

function moveImage(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= props.images.length) return
  const next = [...props.images]
  const current = next[index]
  const other = next[target]
  if (!current || !other) return
  next[index] = other
  next[target] = current
  emit('update:images', next)
}

function removeImage(index: number) {
  if (props.images.length <= 1) return
  emit('update:images', props.images.filter((_, idx) => idx !== index))
}

function addImage() {
  void pickAndUpload(['image'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    emit('update:images', [...props.images, createGalleryImage(uploaded.assetId)])
    emit('update:policy', uploaded.assetId, 'ALLOW')
  })
}

function replaceImage(index: number) {
  const previousId = props.images[index]?.assetId ?? ''
  const previousPolicy = policyOf(previousId)
  void pickAndUpload(['image'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    updateImage(index, { assetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, previousPolicy)
  })
}

function addImagesFromLibrary() {
  mediaPicker?.pickMultiple({
    kinds: ['IMAGE'],
    usedIds: props.images.map(item => item.assetId).filter(Boolean),
    title: t(`${SECTION}.heading`),
    onSelectMany: (picked) => {
      const existing = new Set(props.images.map(item => item.assetId))
      const next = [...props.images]
      for (const item of picked) {
        emit('asset-uploaded', item)
        if (!existing.has(item.assetId)) {
          existing.add(item.assetId)
          next.push(createGalleryImage(item.assetId))
          emit('update:policy', item.assetId, 'ALLOW')
        }
      }
      emit('update:images', next)
    }
  })
}

function replaceImageFromLibrary(index: number) {
  const previousId = props.images[index]?.assetId ?? ''
  const previousPolicy = policyOf(previousId)
  mediaPicker?.pickSingle({
    kinds: ['IMAGE'],
    usedIds: props.images.filter((_, idx) => idx !== index).map(item => item.assetId).filter(Boolean),
    title: t(`${SECTION}.replaceImage`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      updateImage(index, { assetId: picked.assetId })
      emit('update:policy', picked.assetId, previousPolicy)
    }
  })
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="editor-card" data-testid="review-editor-gallery-images">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <header class="editor-card__header">
      <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
        <span class="editor-card__badge"><UIcon name="i-lucide-images" class="size-4" /></span>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h3>{{ t(`${SECTION}.heading`) }}</h3>
          <span class="count-pill">{{ images.length }}</span>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <template v-if="images.length > 1">
          <md-outlined-select
            class="batch-select"
            data-testid="review-gallery-batch-select"
            menu-positioning="fixed"
            :label="t(`${DOWNLOAD_EDITOR}.batchLabel`)"
            :value="batchPolicy"
            :disabled="disabled || undefined"
            @change="batchPolicy = valueFromEvent($event) as DownloadPolicy"
          >
            <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
              <div slot="headline">{{ opt.label }}</div>
            </md-select-option>
          </md-outlined-select>
          <md-text-button
            data-testid="review-gallery-batch-apply"
            :disabled="disabled || undefined"
            @click="applyBatch"
          >
            {{ t(`${DOWNLOAD_EDITOR}.batchApply`) }}
          </md-text-button>
        </template>

        <md-filled-tonal-button
          v-if="mediaPicker"
          data-testid="review-gallery-add-library"
          :disabled="disabled || uploading || undefined"
          @click="addImagesFromLibrary"
        >
          <UIcon slot="icon" name="i-lucide-library" class="size-4" />
          {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickAction') }}
        </md-filled-tonal-button>

        <md-outlined-button
          data-testid="review-gallery-add-image"
          :disabled="disabled || uploading || undefined"
          @click="addImage"
        >
          <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
          {{ t(`${SECTION}.addImage`) }}
        </md-outlined-button>
      </div>
    </header>

    <div class="gallery-grid">
      <article
        v-for="(image, idx) in images"
        :key="image.imageId || `${image.assetId}-${idx}`"
        class="gallery-item"
        :data-testid="`review-gallery-image-${idx}`"
      >
        <div class="gallery-item__head">
          <div class="gallery-item__preview">
            <img
              v-if="thumbUrl(image.assetId)"
              loading="lazy"
              decoding="async"
              :src="thumbUrl(image.assetId)"
              alt=""
              @error="brokenThumbs[image.assetId] = true"
            >
            <UIcon v-else name="i-lucide-image" class="size-5 text-[var(--md-sys-color-on-surface-variant)]" />
          </div>
          <div class="min-w-0 flex-1">
            <span class="gallery-item__index">#{{ idx + 1 }}</span>
            <strong class="gallery-item__filename" :title="assetLabel(image.assetId)">{{ assetLabel(image.assetId) }}</strong>
          </div>
          <div class="flex items-center gap-0.5">
            <md-icon-button
              type="button"
              :disabled="disabled || idx === 0 || undefined"
              :aria-label="t('common.moveUp')"
              @click="moveImage(idx, -1)"
            >
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :disabled="disabled || idx === images.length - 1 || undefined"
              :aria-label="t('common.moveDown')"
              @click="moveImage(idx, 1)"
            >
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :data-testid="`review-gallery-remove-${idx}`"
              :disabled="disabled || images.length <= 1 || undefined"
              :title="images.length <= 1 ? t(`${SECTION}.minOneImage`) : t(`${SECTION}.removeImage`)"
              :aria-label="t(`${SECTION}.removeImage`)"
              @click="removeImage(idx)"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>
        </div>

        <div class="gallery-item__fields">
          <md-outlined-text-field
            :label="t(`${SECTION}.imageTitle`)"
            :maxlength="200"
            :value="image.title"
            :disabled="disabled || undefined"
            @input="updateImage(idx, { title: valueFromEvent($event) })"
          />
          <md-outlined-text-field
            :label="t(`${SECTION}.imageCaption`)"
            :maxlength="1000"
            :value="image.caption"
            :disabled="disabled || undefined"
            @input="updateImage(idx, { caption: valueFromEvent($event) })"
          />
          <div class="gallery-item__bottom">
            <md-outlined-select
              class="flex-1"
              menu-positioning="fixed"
              :label="t('download.settings.permission')"
              :value="policyOf(image.assetId)"
              :disabled="disabled || undefined"
              @change="setPolicy(image.assetId, $event)"
            >
              <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                <div slot="headline">{{ opt.label }}</div>
              </md-select-option>
            </md-outlined-select>
            <md-icon-button
              v-if="mediaPicker"
              type="button"
              :data-testid="`review-gallery-replace-library-${idx}`"
              :disabled="disabled || uploading || undefined"
              :title="t('creator.mediaAsset.replaceLibrary')"
              :aria-label="t('creator.mediaAsset.replaceLibrary')"
              @click="replaceImageFromLibrary(idx)"
            >
              <UIcon name="i-lucide-library" class="size-4" />
            </md-icon-button>
            <md-outlined-button
              class="compact-btn"
              :data-testid="`review-gallery-replace-${idx}`"
              :disabled="disabled || uploading || undefined"
              @click="replaceImage(idx)"
            >
              <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
              {{ t(`${SECTION}.replaceImage`) }}
            </md-outlined-button>
          </div>
        </div>
      </article>
    </div>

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

.batch-select {
  min-width: 185px;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 12px;
}

.gallery-item {
  display: grid;
  min-width: 0;
  gap: 10px;
  padding: 14px;
  border-radius: 16px;
  background: var(--md-sys-color-surface-container);
}

.gallery-item__head {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.gallery-item__preview {
  display: grid;
  width: 56px;
  height: 42px;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-high);
}

.gallery-item__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.gallery-item__index {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  color: var(--md-sys-color-primary);
}

.gallery-item__filename {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
}

.gallery-item__fields {
  display: grid;
  min-width: 0;
  gap: 8px;
}

.gallery-item__fields md-outlined-text-field,
.gallery-item__fields md-outlined-select {
  width: 100%;
  min-width: 0;
}

.gallery-item__bottom {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.compact-btn {
  flex-shrink: 0;
  --md-outlined-button-container-height: 40px;
  --md-outlined-button-leading-space: 12px;
  --md-outlined-button-trailing-space: 12px;
  --md-outlined-button-label-text-size: 12px;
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
</style>
