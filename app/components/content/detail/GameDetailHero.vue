<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameDetailDTO } from '../../../features/content/model/game-detail'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ detail: GameDetailDTO }>()
const coverFailed = ref(false)
const coverUrl = computed(() => safeImageUrl(props.detail.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
watch(coverUrl, () => { coverFailed.value = false })
</script>

<template>
  <!-- 标题优先、媒体其次：与视频/音乐详情页统一节奏（h1 + 元信息条置顶，视觉在下方） -->
  <header data-testid="game-detail-hero" class="space-y-4">
    <div class="space-y-2.5">
      <h1 data-testid="game-detail-title" class="text-[1.75rem] font-extrabold leading-tight text-[var(--md-sys-color-on-surface)]">{{ detail.title }}</h1>
      <div class="flex flex-wrap items-center gap-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{{ detail.type }}</span>
        <time v-if="detail.publishedAt">{{ detail.publishedAt }}</time>
        <span v-if="detail.views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ detail.views }}</span>
        <span v-if="detail.likes" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ detail.likes }}</span>
      </div>
    </div>

    <!-- 封面横幅：定高 + 全宽 + object-cover，避免 aspect-ratio 与 max-height 冲突导致的留白 -->
    <div data-testid="game-detail-cover" class="relative h-56 w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] sm:h-64">
      <img v-if="hasCover" :src="coverUrl" :alt="detail.title" class="size-full object-cover" @error="coverFailed = true">
      <ContentCoverPlaceholder v-else kind="game" :title="detail.title" />
      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" aria-hidden="true" />
    </div>

    <p v-if="detail.summary" data-testid="game-detail-summary" class="text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ detail.summary }}</p>

    <div v-if="detail.tags.length" class="flex flex-wrap gap-2">
      <md-assist-chip v-for="tag in detail.tags" :key="tag" :label="tag" />
    </div>
  </header>
</template>
