<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'

const props = withDefaults(defineProps<{ items: GameCardData[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const direction = ref(1)
const reducedMotion = ref(false)
const failedCovers = ref(new Set<string>())
let motionQuery: MediaQueryList | undefined

const games = computed(() => props.items.slice(0, 6))
const activeGame = computed(() => games.value[activeIndex.value] ?? null)
const detailHref = computed(() => '/games/' + encodeURIComponent(activeGame.value?.id ?? ''))

watch(() => games.value.map(item => item.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
})

function hasCover(game: GameCardData): boolean {
  const url = safeImageUrl(game.coverUrl)
  return Boolean(url && !failedCovers.value.has(url))
}

function markCoverFailed(event: Event) {
  failedCovers.value.add((event.target as HTMLImageElement).getAttribute('src') ?? '')
}

function selectGame(index: number, travel?: -1 | 1) {
  if (index < 0 || index >= games.value.length) return
  const distance = (index - activeIndex.value + games.value.length) % games.value.length
  if (distance) direction.value = travel ?? (distance <= games.value.length / 2 ? 1 : -1)
  activeIndex.value = index
}

function move(travel: -1 | 1) {
  if (games.value.length > 1) selectGame((activeIndex.value + travel + games.value.length) % games.value.length, travel)
}

function syncMotion() { reducedMotion.value = Boolean(motionQuery?.matches) }
onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionQuery.addEventListener('change', syncMotion)
  syncMotion()
})
onBeforeUnmount(() => motionQuery?.removeEventListener('change', syncMotion))
</script>

<template>
  <section
    v-if="loading || activeGame"
    :data-testid="loading ? 'games-popular-skeleton' : 'game-feature-showcase'"
    class="game-showcase overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)]"
    :style="{ '--game-showcase-direction': direction }"
    :aria-label="t('pages.games.shelves.popular.title')"
    :aria-roledescription="t('pages.games.shelves.popular.carousel')"
    :aria-busy="loading"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div class="game-showcase__layout">
      <div data-testid="game-showcase-media" class="game-showcase__media group relative overflow-hidden">
        <div v-if="loading" class="game-showcase__visual ef-shimmer" aria-hidden="true" />
        <template v-else-if="activeGame">
          <!-- 保留六张封面以提前加载，进入与离开同时进行，链接保持稳定。 -->
          <Transition v-for="(game, index) in games" :key="game.id" name="game-cover" :css="!reducedMotion">
            <div v-show="index === activeIndex" data-testid="game-showcase-visual" :data-active="index === activeIndex" class="game-showcase__visual" aria-hidden="true">
              <img v-if="hasCover(game)" :data-testid="index === activeIndex ? 'game-showcase-cover' : undefined" class="game-showcase__image absolute inset-0 h-full w-full object-cover" :src="safeImageUrl(game.coverUrl)" alt="" draggable="false" decoding="async" @error="markCoverFailed">
              <ContentCoverPlaceholder v-else kind="game" :title="game.title" />
            </div>
          </Transition>
          <NuxtLink :to="detailHref" :aria-label="activeGame.title" data-testid="game-showcase-cover-link" class="game-showcase__cover-link">
            <span v-if="games.length > 1" class="game-showcase__play text-sm font-medium" aria-hidden="true"><UIcon name="i-lucide-gamepad-2" class="size-4" />{{ t('pages.games.shelves.popular.viewGame') }}</span>
            <md-ripple />
          </NuxtLink>
        </template>
      </div>

      <div data-testid="game-showcase-details" class="game-showcase__details">
        <template v-if="loading">
          <div class="game-showcase__desktop ef-shimmer h-4 w-1/3 rounded-full" aria-hidden="true" />
          <div class="game-showcase__story" aria-hidden="true">
            <div class="ef-shimmer h-14 rounded-[var(--md-sys-shape-large)]" />
            <div class="game-showcase__desktop ef-shimmer h-12 rounded-[var(--md-sys-shape-large)]" />
            <div class="ef-shimmer h-6 w-3/4 rounded-full" />
            <div class="game-showcase__desktop ef-shimmer h-4 w-2/3 rounded-full" />
          </div>
          <div class="game-showcase__desktop game-showcase__selections" aria-hidden="true">
            <div class="ef-shimmer mb-2 h-4 w-24 rounded-full" />
            <div class="game-showcase__thumbnails"><div v-for="index in 6" :key="index" class="game-showcase__thumbnail ef-shimmer" /></div>
          </div>
          <div class="game-showcase__footer" aria-hidden="true"><div class="ef-shimmer h-10 w-28 rounded-full" /><div class="ef-shimmer h-10 w-20 rounded-full" /></div>
        </template>
        <template v-else-if="activeGame">
          <div class="game-showcase__desktop">
            <div class="flex items-center justify-between gap-3 text-xs">
              <p class="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--md-sys-color-primary)]"><UIcon name="i-lucide-gamepad-2" class="size-4 shrink-0" /><span class="truncate">{{ t('pages.games.shelves.popular.featuredLabel') }}</span></p>
              <span data-testid="game-showcase-position" class="shrink-0 tabular-nums text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">{{ String(activeIndex + 1).padStart(2, '0') }} / {{ String(games.length).padStart(2, '0') }}</span>
            </div>
          </div>
          <div class="game-showcase__story">
            <div aria-live="polite" aria-atomic="true">
              <NuxtLink :to="detailHref" data-testid="game-showcase-title-link" class="game-showcase__title-link">
                <h3 data-testid="game-showcase-title" class="line-clamp-2 break-words text-lg font-bold leading-snug sm:text-xl"><span :key="activeGame.id" class="game-showcase__text">{{ activeGame.title }}</span></h3>
              </NuxtLink>
            </div>
            <p v-if="activeGame.summary" :key="`summary-${activeGame.id}`" class="game-showcase__desktop game-showcase__text text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]"><span class="line-clamp-3 break-words">{{ activeGame.summary }}</span></p>
            <ContentCardTags v-if="activeGame.tags.length" :key="activeGame.id" :tags="activeGame.tags" />
            <div :key="`meta-${activeGame.id}`" data-testid="game-showcase-meta" class="game-showcase__meta game-showcase__text flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="min-w-0 max-w-full truncate font-semibold">{{ activeGame.author }}</span>
              <span aria-hidden="true">·</span>
              <span class="truncate">{{ activeGame.engine || activeGame.ago }}</span>
              <span class="ml-auto inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-3" />{{ activeGame.views }}</span>
              <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-heart" class="size-3" />{{ activeGame.likes }}</span>
            </div>
          </div>
          <div v-if="games.length > 1" data-testid="game-showcase-selections" class="game-showcase__desktop game-showcase__selections">
            <p class="mb-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.games.shelves.popular.otherSelections') }}</p>
            <div class="game-showcase__thumbnails">
              <button v-for="(game, index) in games" :key="game.id" type="button" data-testid="game-showcase-thumbnail" class="game-showcase__thumbnail" :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })" :aria-pressed="index === activeIndex" @click="selectGame(index)">
                <span class="absolute inset-0" aria-hidden="true"><img v-if="hasCover(game)" class="absolute inset-0 h-full w-full object-cover" :src="safeImageUrl(game.coverUrl)" alt="" draggable="false" loading="lazy" @error="markCoverFailed"><ContentCoverPlaceholder v-else kind="game" :title="game.title" /></span>
                <md-ripple />
              </button>
            </div>
          </div>
          <div class="game-showcase__footer" :class="{ 'has-navigation': games.length > 1 }">
            <NuxtLink :to="detailHref" data-testid="game-showcase-read" class="game-showcase__read text-sm font-medium">{{ t('pages.games.shelves.popular.viewGame') }}<UIcon name="i-lucide-arrow-right" class="size-4" /><md-ripple /></NuxtLink>
            <div v-if="games.length > 1" data-testid="game-showcase-pagination" class="game-showcase__pagination" role="group" :aria-label="t('pages.games.shelves.popular.otherSelections')">
              <button v-for="(game, index) in games" :key="game.id" type="button" data-testid="game-showcase-pagination-dot" class="game-showcase__dot" :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })" :aria-pressed="index === activeIndex" @click="selectGame(index)"><span /><md-ripple /></button>
            </div>
            <div v-if="games.length > 1" class="game-showcase__navigation">
              <button type="button" data-testid="game-showcase-previous" class="game-showcase__arrow" :aria-label="t('pages.games.shelves.popular.previous')" @click="move(-1)"><UIcon name="i-lucide-chevron-left" class="size-5" /><md-ripple /></button>
              <button type="button" data-testid="game-showcase-next" class="game-showcase__arrow" :aria-label="t('pages.games.shelves.popular.next')" @click="move(1)"><UIcon name="i-lucide-chevron-right" class="size-5" /><md-ripple /></button>
            </div>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<style src="../../../assets/css/game-feature-showcase.css" />

<style scoped>
.game-showcase__visual,
.game-showcase__cover-link { position: absolute; inset: 0; border-radius: inherit; }
.game-showcase__visual { pointer-events: none; }
.game-showcase__cover-link { z-index: 2; }
.game-showcase__image { transition: transform 450ms var(--md-motion-emphasized); }
.game-showcase__title-link { display: block; transition: color 200ms ease; }
.game-showcase__title-link:hover { color: var(--md-sys-color-primary); }
.game-showcase__text { animation: game-text-enter 350ms var(--md-motion-emphasized-decelerate); }
h3 > .game-showcase__text { display: block; }
.game-showcase__thumbnail { position: relative; overflow: hidden; background: var(--md-sys-color-surface-container-high); cursor: pointer; outline: 2px solid transparent; outline-offset: -2px; transition: outline-color 200ms ease, opacity 200ms ease; }
.game-showcase__thumbnail[aria-pressed="true"] { outline-color: var(--md-sys-color-primary); }
.game-showcase__thumbnail[aria-pressed="false"] { opacity: 0.7; }
.game-showcase__thumbnail:hover { opacity: 1; }
.game-showcase__read,
.game-showcase__play { min-height: 2.5rem; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.5rem 1rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.game-showcase__read { position: relative; flex-shrink: 0; }
.game-showcase__play { position: absolute; left: 0.75rem; bottom: 0.75rem; background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); transition: background-color 200ms ease, color 200ms ease; }
.game-showcase__arrow { position: relative; display: grid; width: 2.5rem; height: 2.5rem; place-items: center; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); cursor: pointer; transition: background-color 200ms ease; }
.game-showcase__arrow:hover { background: var(--md-sys-color-primary-container); }
.game-showcase__dot { position: relative; display: grid; min-width: 0; max-width: 2.5rem; height: 2.5rem; flex: 1; place-items: center; border-radius: var(--md-sys-shape-full); cursor: pointer; }
.game-showcase__dot > span { width: 0.375rem; height: 0.375rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-outline); transition: width 400ms var(--md-motion-emphasized), background-color 200ms ease; }
.game-showcase__dot[aria-pressed="true"] > span { width: 1.25rem; background: var(--md-sys-color-primary); }
.game-showcase__arrow:focus-visible,
.game-showcase__dot:focus-visible,
.game-showcase__read:focus-visible,
.game-showcase__title-link:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.game-showcase__thumbnail:focus-visible { outline: 3px solid var(--md-sys-color-primary); outline-offset: 2px; }
.game-showcase__cover-link:focus-visible { outline: 3px solid var(--md-sys-color-primary); outline-offset: -3px; }

@media (hover: hover) and (pointer: fine) {
  .game-showcase__media:hover .game-showcase__image,
  .game-showcase__media:focus-within .game-showcase__image { transform: scale(1.02); }
  .game-showcase__cover-link:hover .game-showcase__play { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
}

.game-cover-enter-active,
.game-cover-leave-active { transition: opacity 450ms var(--md-motion-emphasized-decelerate), transform 600ms var(--md-motion-emphasized); }
.game-cover-enter-active { z-index: 1; }
.game-cover-enter-from { opacity: 0; transform: translateX(calc(var(--game-showcase-direction) * 1.5rem)) scale(1.025); }
.game-cover-leave-to { opacity: 0; transform: translateX(calc(var(--game-showcase-direction) * -1rem)) scale(1.01); }

@keyframes game-text-enter {
  from { opacity: 0.35; transform: translateX(calc(var(--game-showcase-direction, 1) * 0.5rem)); }
  to { opacity: 1; transform: translateX(0); }
}

@media (prefers-reduced-motion: reduce) {
  .game-showcase__image,
  .game-showcase__title-link,
  .game-showcase__thumbnail,
  .game-showcase__play,
  .game-showcase__arrow,
  .game-showcase__dot > span,
  .game-cover-enter-active,
  .game-cover-leave-active { transition: none; }
  .game-showcase__text { animation: none; }
  .game-showcase__media:hover .game-showcase__image,
  .game-showcase__media:focus-within .game-showcase__image,
  .game-cover-enter-from,
  .game-cover-leave-to { transform: none; }
}

</style>
