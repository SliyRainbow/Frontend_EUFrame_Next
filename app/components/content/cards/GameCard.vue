<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ data: GameCardData }>()

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 2))
const remainingTags = computed(() => Math.max(0, props.data.tags.length - 2))
</script>

<template>
  <article
    data-testid="game-card"
    class="group flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-white ring-1 ring-slate-200 transition-shadow hover:shadow-lg dark:bg-slate-900 dark:ring-slate-800"
  >
    <div
      class="game-card-media relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
    >
      <img
        v-if="hasCover"
        data-testid="game-card-cover"
        class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="game" :title="data.title" />
      <span
        v-if="data.engine"
        data-testid="game-card-engine"
        class="absolute right-2 top-2 rounded bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm"
      >{{ data.engine }}</span>
    </div>
    <div class="flex flex-1 flex-col px-3 pb-3 pt-2.5">
      <h2
        data-testid="game-card-title"
        class="line-clamp-2 min-h-11 text-[15px] font-bold leading-snug text-slate-950 transition-colors group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-400"
      >{{ data.title }}</h2>
      <p
        data-testid="game-card-summary"
        class="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-slate-600 dark:text-slate-300"
      >{{ data.summary }}</p>
      <div
        v-if="visibleTags.length > 0"
        data-testid="game-card-tags"
        class="mt-3 flex min-h-5 min-w-0 items-center gap-1 overflow-hidden"
      >
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="max-w-24 truncate rounded bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900"
        >{{ tag }}</span>
        <span
          v-if="remainingTags > 0"
          class="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >+{{ remainingTags }}</span>
      </div>
      <div
        data-testid="game-card-meta"
        class="mt-auto flex min-w-0 items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500"
      >
        <span class="inline-flex min-w-0 items-center gap-1.5">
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
          <span class="min-w-0 truncate font-medium text-slate-600 dark:text-slate-400">{{ data.author }}</span>
        </span>
        <span class="shrink-0 text-slate-400 dark:text-slate-500">{{ data.ago }}</span>
        <span class="ml-auto inline-flex items-center gap-1">
          <UIcon name="i-lucide-eye" class="size-3" />
          <span class="tabular-nums">{{ data.views }}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-heart" class="size-3" />
          <span class="tabular-nums">{{ data.likes }}</span>
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
[data-testid="game-card"] {
  --game-card-radius: var(--md-sys-shape-large);
  --game-card-media-inset: 0px;
  border-radius: var(--game-card-radius);
}

.game-card-media,
.game-card-media > img,
.game-card-media > :deep(*) {
  border-radius: max(0px, calc(var(--game-card-radius) - var(--game-card-media-inset)));
}
</style>
