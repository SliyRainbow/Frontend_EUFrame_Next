<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ items: GameCardData[] }>()
const { t } = useI18n()
const activeIndex = ref(0)
const failedCovers = ref<Set<string>>(new Set())

const activeGame = computed(() => props.items[activeIndex.value] ?? null)
const selectorGames = computed(() => props.items.slice(0, 4))
const activeCoverUrl = computed(() => activeGame.value ? safeImageUrl(activeGame.value.coverUrl) : '')
const activeHasCover = computed(() => Boolean(activeGame.value && activeCoverUrl.value && !failedCovers.value.has(String(activeGame.value.id))))
const visibleTags = computed(() => activeGame.value?.tags.slice(0, 4) ?? [])

watch(() => props.items.map(item => item.id).join('|'), () => {
  if (activeIndex.value >= props.items.length) activeIndex.value = 0
})

function hasThumbnail(game: GameCardData): boolean {
  return Boolean(safeImageUrl(game.coverUrl) && !failedCovers.value.has(String(game.id)))
}

function markCoverFailed(game: GameCardData) {
  failedCovers.value = new Set([...failedCovers.value, String(game.id)])
}

function selectGame(index: number) {
  if (index >= 0 && index < props.items.length) activeIndex.value = index
}

function move(direction: -1 | 1) {
  if (props.items.length < 2) return
  activeIndex.value = (activeIndex.value + direction + props.items.length) % props.items.length
}
</script>

<template>
  <section v-if="activeGame" data-testid="game-feature-showcase" class="grid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border-y border-slate-200 bg-white text-slate-950 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,0.75fr)] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
    <div data-testid="game-showcase-media" class="group relative h-64 min-w-0 overflow-hidden bg-slate-100 dark:bg-slate-900 sm:h-72 lg:h-[24rem]">
      <NuxtLink :to="`/games/${encodeURIComponent(activeGame.id)}`" :aria-label="activeGame.title" class="absolute inset-0">
        <img
          v-if="activeHasCover"
          data-testid="game-showcase-cover"
          class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          :src="activeCoverUrl"
          :alt="activeGame.title"
          loading="eager"
          @error="markCoverFailed(activeGame)"
        >
        <ContentCoverPlaceholder v-else kind="game" :title="activeGame.title" />
      </NuxtLink>
      <button v-if="items.length > 1" type="button" data-testid="game-showcase-previous" class="showcase-arrow left-3 pointer-events-none opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100" :aria-label="t('pages.games.shelves.popular.previous')" @click="move(-1)">
        <UIcon name="i-lucide-chevron-left" class="size-5" />
      </button>
      <button v-if="items.length > 1" type="button" data-testid="game-showcase-next" class="showcase-arrow right-3 pointer-events-none opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100" :aria-label="t('pages.games.shelves.popular.next')" @click="move(1)">
        <UIcon name="i-lucide-chevron-right" class="size-5" />
      </button>
      <div data-testid="game-showcase-overlay" class="game-showcase-overlay absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 text-white lg:hidden">
        <div class="mb-1 flex items-center gap-2 text-xs text-white/80">
          <span class="font-semibold text-sky-300">{{ t('pages.games.shelves.popular.featuredLabel') }}</span>
          <span>{{ activeGame.engine || activeGame.ago }}</span>
        </div>
        <NuxtLink :to="`/games/${encodeURIComponent(activeGame.id)}`" class="relative inline-block"><h2 data-testid="game-showcase-overlay-title" class="line-clamp-2 text-lg font-bold leading-snug text-white">{{ activeGame.title }}</h2></NuxtLink>
        <div v-if="items.length > 1" data-testid="game-showcase-pagination" class="game-showcase-pagination mt-2 flex gap-1.5" aria-hidden="true">
          <span v-for="(game, index) in items" :key="game.id" data-testid="game-showcase-pagination-dot" class="game-showcase-pagination-dot h-1.5 rounded-full transition-[width,opacity]" :class="index === activeIndex ? 'is-active w-5' : 'is-inactive w-1.5'" />
        </div>
      </div>
    </div>

    <div class="flex min-w-0 flex-col border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 lg:border-l lg:border-t-0 dark:border-slate-800 dark:bg-slate-900/60">
      <p class="text-xs font-semibold text-sky-600 dark:text-sky-400">{{ t('pages.games.shelves.popular.featuredLabel') }}</p>
      <h3 data-testid="game-showcase-title" class="mt-1 line-clamp-2 text-xl font-bold leading-snug text-slate-950 dark:text-slate-100">{{ activeGame.title }}</h3>
      <p class="mt-3 line-clamp-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{{ activeGame.summary }}</p>

      <div v-if="visibleTags.length" class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="tag in visibleTags" :key="tag" class="rounded bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700 ring-1 ring-sky-200/60 dark:bg-slate-800 dark:text-sky-300 dark:ring-transparent">{{ tag }}</span>
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span class="font-semibold text-slate-700 dark:text-slate-300">{{ activeGame.author }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ activeGame.engine || activeGame.ago }}</span>
        <span class="ml-auto inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-3" />{{ activeGame.views }}</span>
        <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-heart" class="size-3" />{{ activeGame.likes }}</span>
      </div>

      <div v-if="selectorGames.length > 1" class="mt-auto pt-4">
        <p class="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{{ t('pages.games.shelves.popular.otherSelections') }}</p>
        <div class="grid grid-cols-4 gap-2">
          <button
            v-for="(game, index) in selectorGames"
            :key="game.id"
            type="button"
            data-testid="game-showcase-thumbnail"
            class="relative aspect-video overflow-hidden rounded-md border-2 bg-slate-100 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:bg-slate-800"
            :class="index === activeIndex ? 'border-sky-500 shadow-sm dark:border-sky-400' : 'border-slate-200 opacity-75 hover:border-slate-300 hover:opacity-100 dark:border-slate-800 dark:opacity-60 dark:hover:opacity-100'"
            :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })"
            @click="selectGame(index)"
          >
            <img v-if="hasThumbnail(game)" class="absolute inset-0 h-full w-full object-cover" :src="safeImageUrl(game.coverUrl)" :alt="game.title" loading="lazy" @error="markCoverFailed(game)">
            <ContentCoverPlaceholder v-else kind="game" :title="game.title" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.game-showcase-pagination-dot {
  background-color: #fff !important;
}

.game-showcase-pagination-dot.is-active {
  opacity: 1;
}

.game-showcase-pagination-dot.is-inactive {
  opacity: 0.45;
}

.showcase-arrow{position:absolute;top:50%;display:grid;height:2.5rem;width:2.5rem;transform:translateY(-50%);place-items:center;border-radius:9999px;background:rgb(15 23 42 / .72);color:white;backdrop-filter:blur(6px);transition:opacity .2s,background-color .2s,color .2s}.showcase-arrow:hover{background:rgb(15 23 42 / .92)}.showcase-arrow:focus-visible{outline:2px solid rgb(125 211 252);outline-offset:2px}
</style>
