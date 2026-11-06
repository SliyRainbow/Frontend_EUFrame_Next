<script setup lang="ts">
/**
 * 资源库里的一个选项。图片按缩略图方块展示——挑图靠看图，文件名与类型是次要信息；
 * 视频、音频等沿用带文件信息的预览卡。
 *
 * 只管展示与点选：选中顺序、上限、是否已在用都由弹窗算好传进来。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import MediaAssetPreview from './MediaAssetPreview.vue'
import { siteImageSrc } from '../../../features/content/editor/rich-text-image'
import type { MediaAssetSummary } from '../../../features/content/model/media-asset'

const props = defineProps<{
  asset: MediaAssetSummary
  /** 选中序号（从 1 起，多选时即插入/添加顺序）；0 表示未选中 */
  order: number
  multiple: boolean
  /** 已经在用（如已在图集里），不能再选 */
  used: boolean
  /** 已选满：未选中的项暂时不能再选 */
  blocked: boolean
}>()

const emit = defineEmits<{
  toggle: []
  /** 双击：单选时直接确认 */
  activate: []
}>()

const { t } = useI18n()
const imageFailed = ref(false)
const isImage = computed(() => props.asset.kind === 'IMAGE')
</script>

<template>
  <button
    type="button"
    role="option"
    :data-testid="`media-library-item-${asset.id}`"
    :aria-selected="order > 0"
    :aria-disabled="used || blocked"
    class="library-option"
    :class="{
      'library-option--image': isImage,
      'library-option--selected': order > 0,
      'library-option--unavailable': used || blocked
    }"
    @click="emit('toggle')"
    @dblclick="emit('activate')"
  >
    <span v-if="isImage" class="library-option__frame">
      <img
        v-if="!imageFailed"
        :src="siteImageSrc(asset.id)"
        :alt="asset.originalFilename"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        draggable="false"
        class="library-option__image"
        @error="imageFailed = true"
      >
      <UIcon v-else name="i-lucide-image-off" class="size-7 text-[var(--md-sys-color-on-surface-variant)]" />
      <span v-if="used" class="library-option__used">{{ t('creator.mediaAsset.library.used') }}</span>
    </span>
    <MediaAssetPreview v-else :asset="asset" compact defer :interactive="false" />

    <span v-if="isImage" class="library-option__caption">
      <span class="truncate" :title="asset.originalFilename">{{ asset.originalFilename }}</span>
      <span v-if="asset.width != null && asset.height != null" class="library-option__size">{{ asset.width }} × {{ asset.height }}</span>
    </span>

    <!-- 多选时未选中也显示空圈：一眼看出可以多选；选中后填入序号 -->
    <span
      v-if="!used && (multiple || order > 0)"
      class="library-option__check"
      :class="{ 'library-option__check--on': order > 0 }"
      aria-hidden="true"
    >
      <template v-if="order > 0">
        <template v-if="multiple">{{ order }}</template>
        <UIcon v-else name="i-lucide-check" class="size-4" />
      </template>
    </span>
  </button>
</template>

<style scoped>
.library-option {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
  text-align: left;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.library-option:hover:not(.library-option--unavailable) {
  border-color: var(--md-sys-color-outline);
}

.library-option:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.library-option--selected {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-primary-container);
}

.library-option--unavailable {
  cursor: not-allowed;
}

.library-option--unavailable:not(.library-option--selected) > :not(.library-option__check) {
  opacity: 0.45;
}

.library-option__frame {
  position: relative;
  display: grid;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  background: var(--md-sys-color-surface-container-high);
}

.library-option__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 150ms var(--md-motion-emphasized, ease), border-radius 150ms ease;
}

/* 选中的图缩进去一圈，和未选中的一眼分开 */
.library-option--selected .library-option__image {
  border-radius: 8px;
  transform: scale(0.86);
}

.library-option__used {
  position: absolute;
  bottom: 6px;
  left: 6px;
  border-radius: 9999px;
  padding: 2px 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-size: 0.75rem;
  font-weight: 600;
}

.library-option__caption {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
  padding: 6px 8px 8px;
  color: var(--md-sys-color-on-surface);
  font-size: 0.75rem;
}

.library-option__size {
  color: var(--md-sys-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
}

.library-option__check {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 2px solid rgb(255 255 255 / 92%);
  border-radius: 9999px;
  color: var(--md-sys-color-on-primary);
  background: rgb(0 0 0 / 28%);
  box-shadow: 0 1px 3px rgb(0 0 0 / 30%);
  font-size: 0.75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.library-option__check--on {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-primary);
}

@media (prefers-reduced-motion: reduce) {
  .library-option,
  .library-option__image {
    transition: none;
  }
}
</style>
