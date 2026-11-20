<script setup lang="ts">
/** 音乐封面卡片展示作品与发布者，供分区货架、聚合信息流和个人主页复用。 */
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../utils/safe-url'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

const props = withDefaults(defineProps<{ data: MusicTrackData; rank?: number }>(), { rank: 0 })

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => avatarFailed.value ? '' : safeImageUrl(props.data.avatarUrl))
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
</script>

<template>
  <div
    data-testid="music-mini-card"
    class="group relative flex h-full min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
  >
    <NuxtLink data-testid="music-mini-card-link" :to="`/music/${encodeURIComponent(data.id)}`" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />
    <div
      data-testid="music-mini-card-cover"
      class="relative aspect-square w-full shrink-0 overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 dark:ring-slate-800"
    >
      <img
        v-if="hasCover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="music" :title="data.title" />
      <span
        v-if="rank"
        data-testid="music-mini-card-rank"
        class="absolute left-2 top-2 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
      <!-- 时长未知就不画角标，同 VideoCard -->
      <span
        v-if="data.duration"
        data-testid="music-mini-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-medium tabular-nums text-white"
      >{{ data.duration }}</span>
    </div>
    <div data-testid="music-mini-card-content" class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
      <h3
        data-testid="music-mini-card-title"
        :title="data.title"
        class="min-w-0 truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>
      <ContentCardSummary data-testid="music-mini-card-summary" :text="data.summary" />
      <ContentCardTags :tags="data.tags" />
      <div
        data-testid="music-mini-card-meta"
        class="mt-auto flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
        :title="data.author"
      >
        <img v-if="avatarUrl" data-testid="music-mini-card-avatar" class="size-5 shrink-0 rounded-full object-cover" :src="avatarUrl" :alt="data.author" loading="lazy" @error="avatarFailed = true">
        <span v-else data-testid="music-mini-card-avatar-fallback" class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 dark:bg-slate-800" role="img" :aria-label="data.author">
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
