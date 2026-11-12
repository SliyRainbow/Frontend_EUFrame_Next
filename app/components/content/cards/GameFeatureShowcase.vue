<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'

const props = defineProps<{ items: GameCardData[] }>()
const { t } = useI18n()
const activeIndex = ref(0)
const failedCovers = ref<Set<string>>(new Set())

const activeGame = computed(() => props.items[activeIndex.value] ?? null)
const selectorGames = computed(() => props.items.slice(0, 4))
const activeCoverUrl = computed(() => activeGame.value ? safeImageUrl(activeGame.value.coverUrl) : '')
const activeHasCover = computed(() => Boolean(activeGame.value && activeCoverUrl.value && !failedCovers.value.has(String(activeGame.value.id))))
const detailHref = computed(() => '/games/' + encodeURIComponent(activeGame.value?.id ?? ''))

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
  <section v-if="activeGame" data-testid="game-feature-showcase" class="carousel-hover-region game-showcase overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)]">
    <div class="game-showcase__layout">
      <div data-testid="game-showcase-media" class="game-showcase__media group relative overflow-hidden">
        <NuxtLink :to="detailHref" :aria-label="activeGame.title" data-testid="game-showcase-cover-link" class="absolute inset-0">
          <img
            v-if="activeHasCover"
            data-testid="game-showcase-cover"
            class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
            :src="activeCoverUrl"
            :alt="activeGame.title"
            loading="eager"
            @error="markCoverFailed(activeGame)"
          >
          <ContentCoverPlaceholder v-else kind="game" :title="activeGame.title" />
        </NuxtLink>
        <button v-if="items.length > 1" type="button" data-testid="game-showcase-previous" class="carousel-hover-control showcase-arrow left-3" :aria-label="t('pages.games.shelves.popular.previous')" @click="move(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-5" />
        </button>
        <button v-if="items.length > 1" type="button" data-testid="game-showcase-next" class="carousel-hover-control showcase-arrow right-3" :aria-label="t('pages.games.shelves.popular.next')" @click="move(1)">
          <UIcon name="i-lucide-chevron-right" class="size-5" />
        </button>
        <div v-if="items.length > 1" data-testid="game-showcase-pagination" class="game-showcase__pagination">
          <button
            v-for="(game, index) in items"
            :key="game.id"
            type="button"
            data-testid="game-showcase-pagination-dot"
            class="grid size-6 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })"
            :aria-pressed="index === activeIndex"
            @click="selectGame(index)"
          >
            <span class="h-1.5 rounded-full bg-white" :class="index === activeIndex ? 'w-5' : 'w-1.5 opacity-60'" />
          </button>
        </div>
      </div>

      <div data-testid="game-showcase-details" class="game-showcase__details">
        <p class="game-showcase__desktop mb-1 text-xs font-semibold text-[var(--md-sys-color-primary)]">{{ t('pages.games.shelves.popular.featuredLabel') }}</p>
        <NuxtLink :to="detailHref" data-testid="game-showcase-title-link">
          <h3 data-testid="game-showcase-title" class="line-clamp-2 break-words text-lg font-bold leading-snug sm:text-xl">{{ activeGame.title }}</h3>
        </NuxtLink>
        <p v-if="activeGame.summary" class="game-showcase__desktop mt-3 text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">
          <span class="line-clamp-3 break-words">{{ activeGame.summary }}</span>
        </p>

        <div v-if="activeGame.tags.length" class="mt-3">
          <ContentCardTags :key="activeGame.id" :tags="activeGame.tags" />
        </div>
        <div data-testid="game-showcase-meta" class="game-showcase__meta mt-3 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span class="min-w-0 max-w-full truncate font-semibold">{{ activeGame.author }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ activeGame.engine || activeGame.ago }}</span>
          <span class="ml-auto inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-3" />{{ activeGame.views }}</span>
          <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-heart" class="size-3" />{{ activeGame.likes }}</span>
        </div>

        <div v-if="selectorGames.length > 1" data-testid="game-showcase-selections" class="game-showcase__desktop mt-auto pt-4">
          <p class="mb-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.games.shelves.popular.otherSelections') }}</p>
          <div class="grid grid-cols-4 gap-2">
            <button
              v-for="(game, index) in selectorGames"
              :key="game.id"
              type="button"
              data-testid="game-showcase-thumbnail"
              class="relative aspect-video overflow-hidden rounded-md border-2 bg-[var(--md-sys-color-surface-container-high)] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              :class="index === activeIndex ? 'border-[var(--md-sys-color-primary)]' : 'border-transparent opacity-75 hover:opacity-100'"
              :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })"
              :aria-pressed="index === activeIndex"
              @click="selectGame(index)"
            >
              <img v-if="hasThumbnail(game)" class="absolute inset-0 h-full w-full object-cover" :src="safeImageUrl(game.coverUrl)" :alt="game.title" loading="lazy" @error="markCoverFailed(game)">
              <ContentCoverPlaceholder v-else kind="game" :title="game.title" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style src="../../../assets/css/game-feature-showcase.css" />

<style scoped>
.showcase-arrow {
  position: absolute;
  top: 50%;
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
  transform: translateY(-50%);
  place-items: center;
  border-radius: var(--md-sys-shape-full);
  background: rgb(0 0 0 / 72%);
  color: #fff;
  backdrop-filter: blur(6px);
}

.showcase-arrow:hover {
  background: rgb(0 0 0 / 92%);
}

.showcase-arrow:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

</style>
