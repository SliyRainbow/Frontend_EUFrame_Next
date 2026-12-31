<script setup lang="ts">
/** 音乐唱片头舱卡片展示作品与发布者，供分区货架、聚合信息流和个人主页复用。 */
import { computed, ref } from 'vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

const props = withDefaults(defineProps<{ data: MusicTrackData, rank?: number }>(), { rank: 0 })

const failedCover = ref('')
const failedAvatar = ref('')
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && coverUrl.value !== failedCover.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && avatarUrl.value !== failedAvatar.value))
</script>

<template>
  <div
    data-testid="music-mini-card"
    class="music-mini-card group relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2 sm:p-2.5"
  >
    <NuxtLink data-testid="music-mini-card-link" :to="`/music/${encodeURIComponent(data.id)}`" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />

    <div
      data-testid="music-mini-card-media"
      class="music-mini-card__capsule shrink-0 bg-[var(--ef-content-card-media)] ring-1 ring-inset ring-black/5 dark:ring-white/7"
    >
      <template v-if="hasCover">
        <img
          :src="coverUrl"
          alt=""
          aria-hidden="true"
          decoding="async"
          loading="lazy"
          class="music-mini-card__ambient"
        >
        <span aria-hidden="true" class="music-mini-card__ambient-veil" />
      </template>

      <div class="music-mini-card__disc-unit">
        <div
          data-testid="music-mini-card-cover"
          class="music-mini-card__cover aspect-square overflow-hidden bg-[var(--md-sys-color-surface-container-lowest)] ring-1 ring-inset ring-black/8 dark:bg-[var(--md-sys-color-surface-container-high)] dark:ring-white/12"
        >
          <img
            v-if="hasCover"
            v-image-failure="source => { failedCover = source }"
            decoding="async"
            class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
            :src="coverUrl"
            :alt="data.title"
            loading="lazy"
          >
          <ContentCoverPlaceholder v-else kind="music" :title="data.title" />
          <!-- 仅在确有音频时长时绘制角标，避免无直连音频资源帖产生误导 -->
          <span
            v-if="data.duration"
            data-testid="music-mini-card-duration"
            class="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[0.625rem] leading-none font-medium tabular-nums text-white"
          >{{ data.duration }}</span>
        </div>

        <div data-testid="music-mini-card-vinyl" aria-hidden="true" class="music-mini-card__vinyl">
          <span class="music-mini-card__vinyl-label" />
        </div>

        <span
          v-if="rank"
          data-testid="music-mini-card-rank"
          class="absolute -left-1 -top-1 z-[3] rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
        >{{ String(rank).padStart(2, '0') }}</span>
      </div>

      <div class="music-mini-card__track-head">
        <h3
          data-testid="music-mini-card-title"
          :title="data.title"
          class="line-clamp-3 min-w-0 [overflow-wrap:anywhere] text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >
          {{ data.title }}
        </h3>
      </div>
    </div>

    <div data-testid="music-mini-card-content" class="flex min-w-0 flex-1 flex-col gap-1.5 px-1.5 pb-1 pt-0.5">
      <ContentCardSummary data-testid="music-mini-card-summary" :text="data.summary" />
      <ContentCardTags :tags="data.tags" class="mt-1.5 first:mt-0.5" />
      <div
        data-testid="music-mini-card-meta"
        class="mt-auto flex min-w-0 items-center gap-1.5 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400"
        :title="data.author"
      >
        <img v-if="hasAvatar" v-image-failure="source => { failedAvatar = source }" decoding="async" data-testid="music-mini-card-avatar" class="size-5 shrink-0 rounded-full object-cover" :src="avatarUrl" :alt="data.author" loading="lazy">
        <span v-else data-testid="music-mini-card-avatar-fallback" class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500" role="img" :aria-label="data.author">
          <UIcon name="i-lucide-user" class="size-3" aria-hidden="true" />
        </span>
        <span data-testid="music-mini-card-author" class="min-w-0 truncate">{{ data.author }}</span>
        <span data-testid="music-mini-card-stats" class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500">
          <span class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </div>
</template>

<style src="../../../assets/css/music-mini-card.css" />
