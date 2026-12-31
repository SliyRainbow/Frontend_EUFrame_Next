<script setup lang="ts">
/**
 * 图集卡。交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准）：悬停只放大图片，
 * 卡片不加深阴影；键盘聚焦给 focus-visible 描边。
 *
 * 各端都以整张图片为卡片；桌面悬浮显示资料，触屏默认显示简介与标签。
 * 标签自然换行；内容较多时图片随卡片增高，标签搜索与作品导航保持独立。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { GalleryCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import { getGalleryCoverAspectRatio } from '../../../features/content/presentation/cardLayout'

const props = defineProps<{ data: GalleryCardData }>()
const summary = computed(() => props.data.summary?.trim() ?? '')
const tags = computed(() => [...new Set(props.data.tags.map(tag => tag.trim()).filter(Boolean))])
const hasDetails = computed(() => Boolean(summary.value || tags.value.length))
const tagsOpen = ref(false)
watch(() => props.data.id, () => { tagsOpen.value = false })

const aspectRatio = computed(() => getGalleryCoverAspectRatio(props.data))

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))
const detailHref = computed(() => `/gallery/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <article
    data-testid="gallery-card"
    class="gallery-card group relative grid w-full min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] break-inside-avoid bg-[var(--ef-content-card-media)]"
    :class="{ 'is-tags-open': tagsOpen }"
    :style="{ '--gallery-cover-ratio': String(aspectRatio) }"
  >
    <NuxtLink
      data-testid="gallery-card-link"
      :to="detailHref"
      :aria-label="data.title"
      :aria-description="summary || undefined"
      class="gallery-card__link absolute inset-0 z-10 rounded-[inherit]"
    />
    <div data-testid="gallery-card-media" class="gallery-card__media relative bg-[var(--ef-content-card-media)]">
      <img
        v-if="hasCover"
        v-image-failure="() => { coverFailed = true }"
        decoding="async"
        data-testid="gallery-card-cover"
        class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
      >
      <ContentCoverPlaceholder v-else kind="gallery" :title="data.title" />
    </div>

    <!-- 资料和图片叠在同一网格，资料自然撑高卡片，不另设滚动区域。 -->
    <div
      data-testid="gallery-card-hover"
      class="gallery-card__overlay pointer-events-none min-w-0 space-y-1.5 p-4 transition duration-200"
    >
      <h3 :title="data.title" class="gallery-card__title min-w-0 truncate text-sm font-semibold leading-5">
        {{ data.title }}
      </h3>
      <div
        v-if="hasDetails"
        data-testid="gallery-card-description"
        class="gallery-card__description min-w-0 space-y-1.5"
      >
        <ContentCardSummary data-testid="gallery-card-summary" class="gallery-card__summary" :text="summary" />
        <div v-if="tags.length" data-testid="gallery-card-tags" class="gallery-card__tags mt-1.5">
          <ContentCardTags :key="data.id" :tags="tags" @open-change="tagsOpen = $event" />
        </div>
      </div>
      <div class="flex min-w-0 items-center gap-1.5 text-xs">
        <img
          v-if="hasAvatar"
          v-image-failure="() => { avatarFailed = true }"
          decoding="async"
          data-testid="gallery-card-avatar"
          class="size-4 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.author"
          loading="lazy"
        >
        <span
          v-else
          data-testid="gallery-card-avatar-fallback"
          class="gallery-card__avatar grid size-4 shrink-0 place-items-center rounded-full"
        >
          <UIcon name="i-lucide-user" class="size-2.5" />
        </span>
        <span class="gallery-card__author min-w-0 truncate">{{ data.author }}</span>
        <span data-testid="gallery-card-stats" class="ml-auto inline-flex shrink-0 items-center gap-2">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
            <span class="tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
            <span class="tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.gallery-card { container: gallery-card / inline-size; contain: layout paint; grid-template-columns: minmax(0, 1fr); }
.gallery-card__media { grid-area: 1 / 1; width: 100%; aspect-ratio: var(--gallery-cover-ratio); min-height: 100%; overflow: hidden; }
.gallery-card__overlay {
  grid-area: 1 / 1;
  align-self: end;
  position: relative;
  z-index: 20;
  background: linear-gradient(to top, rgb(0 0 0 / 85%), rgb(0 0 0 / 45%), transparent);
  color: #fff;
}
.gallery-card__title { color: #fff; }
.gallery-card__avatar { background: rgb(255 255 255 / 20%); }
.gallery-card__summary { color: #fff; }
.gallery-card__link:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.gallery-card__tags { pointer-events: auto; }
@container gallery-card (max-width: 10rem) {
  .gallery-card__author { display: none; }
}
@media (hover: hover) and (pointer: fine) {
  .gallery-card__overlay {
    opacity: 0;
    transform: translateY(20%);
  }

  .group:hover .gallery-card__overlay,
  .group:focus-within .gallery-card__overlay,
  .is-tags-open .gallery-card__overlay {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
