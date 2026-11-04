<script setup lang="ts">
/**
 * 音乐方卡（音乐分区货架、首页与个人主页的异构列表）。
 * 外观与交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准，规范写在那里）；
 * 音乐分区专属的只有方形封面和"音乐人 · 专辑"这一行。
 *
 * 以前它本身是无底色的，只在首页被一条全局样式临时套上卡片底色——同一张卡换个页面
 * 就换个样子。现在底色长在组件自己身上，哪里用都一样。
 */
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ data: MusicTrackData; rank?: number }>(), { rank: 0 })

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
</script>

<template>
  <NuxtLink
    data-testid="music-mini-card"
    :to="`/music/${encodeURIComponent(data.id)}`"
    :aria-label="data.title"
    class="group flex h-full min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div
      data-testid="music-mini-card-cover"
      class="relative aspect-square w-full overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 dark:ring-slate-800"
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
    <div data-testid="music-mini-card-content" class="flex flex-col gap-1 px-4 pb-4 pt-2">
      <h3
        data-testid="music-mini-card-title"
        class="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>
      <div
        data-testid="music-mini-card-meta"
        class="truncate text-xs text-slate-500 dark:text-slate-400"
      >{{ data.artist }} · {{ data.album }}</div>
    </div>
  </NuxtLink>
</template>
