<script setup lang="ts">
/**
 * 售后时间线单步附带的私有凭证缩略图组：买家、店主、平台裁定三侧共用。
 * 点击任意缩略图通过全局 `useImageLightbox()` 唤起无损全屏灯箱浏览该步骤全部凭证。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import { useImageLightbox } from '../../composables/ui/useImageLightbox'
import type { AfterSaleEvidenceView } from '../../features/commerce/model/afterSale'
import { safeImageUrl } from '../../utils/safeUrl'

const props = withDefaults(defineProps<{
  evidences?: readonly AfterSaleEvidenceView[]
  title?: string
  testIdPrefix?: string
}>(), {
  evidences: () => [],
  title: undefined,
  testIdPrefix: 'after-sale-evidence'
})

const { t } = useI18n()
const { openImageLightbox } = useImageLightbox()
const brokenIds = ref<Record<string, boolean>>({})

const items = computed(() =>
  (props.evidences ?? []).flatMap((evidence, index) => {
    const src = safeImageUrl(evidence.url)
    if (!src) return []
    return [{
      assetId: evidence.assetId,
      src,
      alt: t('pages.afterSales.evidence.imageAlt', { index: index + 1 })
    }]
  })
)

function markBroken(assetId: string) {
  brokenIds.value = { ...brokenIds.value, [assetId]: true }
}

function openAt(index: number) {
  if (!items.value.length) return
  openImageLightbox({
    title: props.title ?? t('pages.afterSales.evidence.lightboxTitle'),
    images: items.value.map(item => ({
      id: item.assetId,
      src: item.src,
      alt: item.alt
    })),
    index
  })
}
</script>

<template>
  <div
    v-if="items.length"
    :data-testid="`${testIdPrefix}-grid`"
    class="mt-2 flex flex-wrap gap-2"
  >
    <button
      v-for="(item, index) in items"
      :key="`${item.assetId}-${index}`"
      type="button"
      :data-testid="`${testIdPrefix}-thumb-${index}`"
      :aria-label="t('pages.afterSales.evidence.previewImage', { index: index + 1 })"
      class="group relative size-16 cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/75 bg-[var(--md-sys-color-surface-container)] transition-colors hover:border-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] sm:size-20"
      @click="openAt(index)"
    >
      <img
        v-if="!brokenIds[item.assetId]"
        :src="item.src"
        :alt="item.alt"
        loading="lazy"
        decoding="async"
        class="size-full object-cover transition-transform duration-200 group-hover:scale-105"
        @error="markBroken(item.assetId)"
      >
      <span
        v-else
        class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"
        aria-hidden="true"
      >
        <UIcon name="i-lucide-image-off" class="size-5 opacity-65" />
      </span>
    </button>
  </div>
</template>
