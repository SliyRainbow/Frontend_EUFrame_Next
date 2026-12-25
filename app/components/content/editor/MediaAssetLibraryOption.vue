<script setup lang="ts">
/** 资源库选项。弹窗负责管理选中顺序和可选状态。 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import MediaAssetPreview from './MediaAssetPreview.vue'
import { siteImageSrc } from '../../../features/content/editor/richTextImage'
import type { MediaAssetSummary } from '../../../features/media/model/asset'

const props = withDefaults(defineProps<{
  asset: MediaAssetSummary & { usedInArticle?: boolean }
  /** 选中序号（从 1 起，多选时即插入/添加顺序）；0 表示未选中 */
  order: number
  multiple: boolean
  /** 已经在用（如已在图集里），不能再选 */
  used: boolean
  /** 已选满：未选中的项暂时不能再选 */
  blocked: boolean
  /** 混排网格中统一按紧凑文件行展示，保持卡片高度整齐 */
  compactRow?: boolean
}>(), {
  compactRow: false
})

const emit = defineEmits<{
  toggle: []
  /** 双击：单选时直接确认 */
  activate: []
}>()

const { t } = useI18n()
const imageFailed = ref(false)
const layout = computed(() => {
  if (props.compactRow) return 'row'
  if (props.asset.kind === 'IMAGE') return 'image'
  return props.asset.kind === 'VIDEO' || props.asset.kind === 'AUDIO' ? 'card' : 'row'
})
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
      'library-option--row': layout === 'row',
      'library-option--selected': order > 0,
      'library-option--unavailable': used || blocked
    }"
    @click="emit('toggle')"
    @dblclick="emit('activate')"
  >
    <md-ripple v-if="!used && !blocked" />
    <span v-if="layout === 'image'" class="library-option__frame">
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
      <span v-else-if="asset.usedInArticle" class="library-option__in-work">{{ t('creator.mediaAsset.library.inCurrentWork') }}</span>
    </span>
    <template v-else>
      <MediaAssetPreview :key="layout" class="min-w-0 flex-1" :asset="asset" :layout="layout" compact defer :interactive="false" />
      <span v-if="used" class="library-option__badge">{{ t('creator.mediaAsset.library.used') }}</span>
      <span v-else-if="asset.usedInArticle" class="library-option__badge library-option__badge--work">{{ t('creator.mediaAsset.library.inCurrentWork') }}</span>
    </template>

    <span v-if="layout === 'image'" class="library-option__caption">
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
  --md-ripple-hover-color: var(--md-sys-color-primary);
  --md-ripple-pressed-color: var(--md-sys-color-primary);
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

.library-option--unavailable:not(.library-option--selected) > :not(.library-option__check, .library-option__badge) {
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

.library-option__used,
.library-option__in-work,
.library-option__badge {
  position: absolute;
  border-radius: 9999px;
  padding: 2px 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-size: 0.75rem;
  font-weight: 600;
}

.library-option__used,
.library-option__in-work {
  bottom: 6px;
  left: 6px;
}

.library-option__badge {
  top: 8px;
  left: 8px;
}

.library-option__in-work,
.library-option__badge--work {
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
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

/* 文件行按标记的实际宽度排版，采用标准 MD3 空心轮廓圈 / 实心主色选中圈，不使用画面浮层的黑底白边投影。 */
.library-option--row {
  flex-direction: row;
  align-items: center;
  border-radius: 14px;
  padding-inline-end: 14px;
  border-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
}

.library-option--row:hover:not(.library-option--unavailable):not(.library-option--selected) {
  background: var(--md-sys-color-surface-container);
  border-color: var(--md-sys-color-outline);
}

.library-option--row.library-option--selected {
  border-color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary-container) 52%, var(--md-sys-color-surface));
}

.library-option--row .library-option__badge,
.library-option--row .library-option__check {
  position: static;
  flex-shrink: 0;
}

.library-option--row .library-option__check {
  width: 22px;
  height: 22px;
  border: 1.75px solid var(--md-sys-color-outline);
  background: transparent;
  box-shadow: none;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.library-option--row:hover:not(.library-option--unavailable):not(.library-option--selected) .library-option__check {
  border-color: var(--md-sys-color-primary);
}

.library-option--row .library-option__check--on {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.library-option--row .library-option__badge + .library-option__check {
  margin-inline-start: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .library-option,
  .library-option__image {
    transition: none;
  }
}
</style>
