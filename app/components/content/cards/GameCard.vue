<script setup lang="ts">
/**
 * 游戏卡。外观与交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准，规范写在那里）。
 *
 * 游戏分区专属的只有两处：16:9 主视觉图，以及标题下的一行标签（平台 / 玩法等）。
 * 标签用与文学卡相同的中性小胶囊——它是辅助信息，不该比标题还抢眼。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{
  data: GameCardData
  rank?: number
}>(), {
  rank: 0
})

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 3))
const detailHref = computed(() => `/games/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <NuxtLink
    data-testid="game-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex h-full min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div
      data-testid="game-card-thumb"
      class="relative aspect-video w-full overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 dark:ring-slate-800"
    >
      <img
        v-if="hasCover"
        data-testid="game-card-cover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="game" :title="data.title" />
      <span
        v-if="rank"
        data-testid="game-card-rank"
        class="absolute left-2 top-2 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
    </div>

    <div class="flex flex-1 flex-col gap-2 px-4 pb-4 pt-2">
      <h3
        data-testid="game-card-title"
        class="line-clamp-2 h-10 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>

      <div
        v-if="visibleTags.length > 0"
        data-testid="game-card-tags"
        class="flex flex-wrap gap-1.5"
      >
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >{{ tag }}</span>
      </div>

      <div
        data-testid="game-card-meta"
        class="mt-auto flex min-w-0 items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          data-testid="game-card-avatar"
          class="size-5 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.author"
          loading="lazy"
          @error="avatarFailed = true"
        >
        <span
          v-else
          data-testid="game-card-avatar-fallback"
          class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
        >
          <UIcon name="i-lucide-user" class="size-3" />
        </span>
        <span class="min-w-0 truncate">{{ data.author }}</span>
        <span class="shrink-0 text-slate-400 dark:text-slate-500">{{ data.ago }}</span>
        <span class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3" />
            <span class="tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3" />
            <span class="tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
