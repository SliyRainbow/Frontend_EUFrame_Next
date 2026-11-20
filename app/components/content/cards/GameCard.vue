<script setup lang="ts">
/**
 * 游戏卡。外观与交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准，规范写在那里）。
 *
 * 16:9 主视觉图配合标题、共用标签行及发布者信息。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../utils/safe-url'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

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

const detailHref = computed(() => `/games/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <div
    data-testid="game-card"
    class="group relative flex h-full min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
  >
    <NuxtLink data-testid="game-card-link" :to="detailHref" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />
    <div
      data-testid="game-card-thumb"
      class="relative aspect-video w-full shrink-0 overflow-hidden bg-[var(--ef-content-card-media)]"
    >
      <img
        v-if="hasCover"
        decoding="async"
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

    <div class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
      <h3
        data-testid="game-card-title"
        :title="data.title"
        class="min-w-0 truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>
      <ContentCardSummary data-testid="game-card-summary" :text="data.summary" />
      <ContentCardTags :tags="data.tags" />

      <div
        data-testid="game-card-meta"
        :title="data.author"
        class="content-card-meta mt-auto flex min-w-0 items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          decoding="async"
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
        <span class="content-card-meta__name min-w-0 truncate">{{ data.author }}</span>
        <span data-testid="game-card-stats" class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500">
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

<style src="../../../assets/css/content-card-meta.css" />
