<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GalleryCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

/**
 * 图库方形迷你卡：方封面 + 卡底标题/画师/赞数。
 * 从 [GalleryRankingRow](./GalleryRankingRow.vue) 抽出的通用单元——首页热门排行（6 列网格）
 * 与子分类页「本分类热门」横滚货架共用同一卡；rank>0 时显示名次角标（第 1 名高亮），0 不显示。
 */
const props = withDefaults(defineProps<{ data: GalleryCardData; rank?: number }>(), { rank: 0 })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(coverUrl, () => { coverFailed.value = false })
watch(avatarUrl, () => { avatarFailed.value = false })
</script>

<template>
  <NuxtLink
    :to="`/gallery/${encodeURIComponent(data.id)}`"
    data-testid="gallery-mini-card"
    :aria-label="data.title"
    class="gallery-mini-card group relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2 select-none"
  >
    <!-- 画作封面框 -->
    <div class="relative aspect-square w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--ef-content-card-media)]">
      <img
        v-if="coverUrl && !coverFailed"
        decoding="async"
        :src="coverUrl"
        alt=""
        class="gallery-mini-card__image size-full object-cover"
        loading="lazy"
        draggable="false"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="gallery" :title="data.title" />

      <!-- 排名使用主题色标记，第一名以主色突出。 -->
      <div v-if="rank" class="absolute left-2 top-2 z-10">
        <span
          data-testid="gallery-mini-card-rank"
          class="inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
          :class="rank === 1 ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'"
        >
          {{ rank }}
        </span>
      </div>

      <!-- 右上角多图标示 -->
      <div class="absolute right-2 top-2 z-10">
        <span class="grid size-7 place-items-center rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">
          <UIcon name="i-lucide-layers" class="size-3.5" />
        </span>
      </div>
    </div>

    <!-- 紧凑卡底：标题 + 画师微条 -->
    <div class="flex min-w-0 flex-col gap-1">
      <h3 class="line-clamp-2 h-8 break-words text-xs font-semibold text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">
        {{ data.title }}
      </h3>
      <div class="flex min-w-0 items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <div class="flex min-w-0 items-center gap-1">
          <img
            v-if="avatarUrl && !avatarFailed"
            decoding="async"
            :src="avatarUrl"
            alt=""
            class="size-3.5 shrink-0 rounded-full object-cover"
            loading="lazy"
            @error="avatarFailed = true"
          >
          <span class="truncate">{{ data.author }}</span>
        </div>
        <span class="inline-flex shrink-0 items-center gap-1">
          <UIcon name="i-lucide-heart" class="size-3" />
          <span class="tabular-nums">{{ data.likes }}</span>
        </span>
      </div>
    </div>
    <md-ripple />
  </NuxtLink>
</template>

<style scoped>
.gallery-mini-card { color: var(--md-sys-color-on-surface); }
.gallery-mini-card:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.gallery-mini-card__image { transition: transform 500ms var(--md-motion-emphasized); }
@media (hover: hover) and (pointer: fine) {
  .gallery-mini-card:hover .gallery-mini-card__image,
  .gallery-mini-card:focus-visible .gallery-mini-card__image { transform: scale(1.03); }
}
@media (prefers-reduced-motion: reduce) {
  .gallery-mini-card__image { transition: none; }
  .gallery-mini-card:hover .gallery-mini-card__image,
  .gallery-mini-card:focus-visible .gallery-mini-card__image { transform: none; }
}
</style>
