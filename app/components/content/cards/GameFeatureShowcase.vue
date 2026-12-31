<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import CarouselPagination from '../common/CarouselPagination.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import CarouselProgress from '../common/CarouselProgress.vue'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselTap } from '../../../composables/ui/useCarouselTap'
import { useElementWidth } from '../../../composables/ui/useElementWidth'
import { createTransitionInteraction } from '../../../utils/uiMotion'

const props = withDefaults(defineProps<{ items: GameCardData[], loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const featureId = useId()
const reducedMotion = useReducedMotion()
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const choices = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const width = useElementWidth(root)
const compact = computed(() => width.value > 0 && width.value < 640)
const direction = ref<1 | -1>(1)
const posterGeneration = ref(0)
const posterInteraction = createTransitionInteraction()
const pendingFocus = ref('')
const activeIndex = ref(0)
const failedCovers = ref(new Set<string>())
const games = computed(() => props.items.slice(0, 6))
const activeGame = computed(() => games.value[activeIndex.value] ?? null)
const { interacting, handlers: swipeHandlers } = useCarouselSwipe({ enabled: () => !props.loading && games.value.length > 1, onSwipe: move })
const { interacting: tapping, handlers: tapHandlers } = useCarouselTap()
const detailHref = computed(() => '/games/' + encodeURIComponent(activeGame.value?.id ?? ''))
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 8000,
  enabled: () => !props.loading && games.value.length > 1 && !reducedMotion.value,
  paused: () => interacting.value || tapping.value || hovered.value || focused.value || Boolean(pendingFocus.value) || tagsOpen.value,
  onAdvance: () => move(1)
})

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function onFocusIn(event: FocusEvent) {
  // 鼠标选择保留原生焦点，仅可见的键盘焦点暂停轮播。
  focused.value = (event.target as HTMLElement).matches(':focus-visible')
}

function onControlEnter(event: PointerEvent) {
  if (event.pointerType === 'mouse') hovered.value = true
}

function revealChoice(index: number) {
  const element = choices.value
  const button = element?.querySelectorAll<HTMLButtonElement>('[data-game-choice]')[index]
  if (!element?.clientWidth || !button) return
  const viewport = element.getBoundingClientRect()
  const bounds = button.getBoundingClientRect()
  if (bounds.left < viewport.left || bounds.right > viewport.right) {
    element.scrollTo({ left: button.offsetLeft, behavior: 'instant' })
  }
}

function selectGame(index: number, travel?: -1 | 1) {
  if (!Number.isInteger(index) || index < 0 || index >= games.value.length || props.loading) return
  const distance = (index - activeIndex.value + games.value.length) % games.value.length
  if (distance) direction.value = travel ?? (distance <= games.value.length / 2 ? 1 : -1)
  if (distance && compact.value && !reducedMotion.value) posterGeneration.value++
  activeIndex.value = index
  void nextTick(() => revealChoice(index))
  resetAutoplay()
}

const mobilePreviews = computed(() => games.value.length > 1
  ? [
      { side: 'previous', index: (activeIndex.value + games.value.length - 1) % games.value.length },
      { side: 'next', index: (activeIndex.value + 1) % games.value.length }
    ].map(item => ({ ...item, game: games.value[item.index]! }))
  : [])

function move(travel: -1 | 1) {
  if (games.value.length > 1) selectGame((activeIndex.value + travel + games.value.length) % games.value.length, travel)
}

function beforePosterLeave(element: Element) {
  const focusedElement = document.activeElement
  if (focusedElement instanceof HTMLElement && element.contains(focusedElement) && focusedElement.matches(':focus-visible')) {
    pendingFocus.value = focusedElement.dataset.testid || 'game-showcase-cover-link'
  }
  posterInteraction.suspend(element)
}

function afterPosterEnter(element: Element) {
  if (pendingFocus.value && document.activeElement === document.body) {
    const control = element.querySelector<HTMLElement>(`[data-testid="${pendingFocus.value}"]`)
    const target = control?.getClientRects().length ? control : element.querySelector<HTMLElement>('[data-testid="game-showcase-cover-link"]')
    target?.focus({ preventScroll: true })
  }
  pendingFocus.value = ''
}

function hasCover(game: GameCardData): boolean {
  const url = safeImageUrl(game.coverUrl)
  return Boolean(url && !failedCovers.value.has(url))
}

function markCoverFailed(source: string) {
  failedCovers.value.add(source)
}

async function onKeyDown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || props.loading || !games.value.length) return
  const fromChoice = (event.target as Element).closest('[data-game-choice]')
  const keys = fromChoice ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'] : ['ArrowLeft', 'ArrowRight', 'Home', 'End']
  if (!keys.includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Home') selectGame(0)
  else if (event.key === 'End') selectGame(games.value.length - 1)
  else move(event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1)
  if (fromChoice) {
    await nextTick()
    choices.value?.querySelectorAll<HTMLButtonElement>('[data-game-choice]')[activeIndex.value]?.focus({ preventScroll: true })
  }
}

watch(() => activeGame.value?.id, () => { tagsOpen.value = false })
watch(() => games.value.map(item => item.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  void nextTick(() => revealChoice(activeIndex.value))
  resetAutoplay()
})
</script>

<template>
  <section
    v-if="loading || activeGame" ref="root"
    :data-testid="loading ? 'games-popular-skeleton' : 'game-feature-showcase'" class="game-showcase" :style="{ '--game-showcase-count': loading ? 6 : games.length, '--game-poster-direction': direction }"
    :aria-label="t('pages.games.shelves.popular.title')" :aria-roledescription="t('pages.games.shelves.popular.carousel')"
    :aria-busy="loading" @keydown="onKeyDown"
    @mouseleave="hovered = false" @pointerdown="focused = false; pendingFocus = ''"
    @focusin="onFocusIn" @focusout="onFocusOut" @keydown.capture="focused = true"
  >
    <div v-bind="{ ...swipeHandlers, ...tapHandlers }" class="game-showcase__layout ui-carousel-swipe" :class="{ 'is-single': !loading && games.length === 1 }">
      <Transition name="game-poster" mode="out-in" :css="compact && !loading && !reducedMotion" @before-leave="beforePosterLeave" @after-leave="posterInteraction.restore" @after-enter="afterPosterEnter">
        <div :key="posterGeneration" class="game-showcase__presentation">
          <article :id="featureId" data-testid="game-showcase-feature" class="game-showcase__feature" :data-active-id="activeGame?.id" :aria-labelledby="loading ? undefined : featureId + '-title'">
            <template v-if="loading">
              <div data-testid="game-showcase-media" class="game-showcase__media" aria-hidden="true">
                <div class="game-showcase__artwork ef-shimmer" />
              </div>
              <div class="game-showcase__overlay" aria-hidden="true">
                <div class="game-showcase__story">
                  <div class="game-showcase__title ef-shimmer w-64 rounded" />
                  <div class="game-showcase__identity ef-shimmer h-6 w-20 rounded-full" />
                  <div class="game-showcase__tags">
                    <div class="flex gap-1.5">
                      <div v-for="index in 3" :key="index" class="ef-shimmer h-6 w-16 shrink-0 rounded-full" />
                    </div>
                  </div>
                  <div class="game-showcase__summary ef-shimmer w-full rounded" />
                  <div class="game-showcase__footer ui-carousel-action">
                    <div class="game-showcase__action ef-shimmer h-10 w-32" />
                    <div class="game-showcase__details">
                      <div class="ef-shimmer h-6 w-24 rounded" />
                      <div class="ef-shimmer h-4 w-32 rounded" />
                    </div>
                  </div>
                </div>
              </div>
            </template>
            <template v-else-if="activeGame">
              <div data-testid="game-showcase-media" class="game-showcase__media">
                <Transition v-for="(game, index) in games" :key="game.id" name="game-cover" :css="!reducedMotion">
                  <div v-show="index === activeIndex" class="game-showcase__artwork" aria-hidden="true">
                    <img
                      v-if="hasCover(game)" v-image-failure="markCoverFailed" :data-testid="index === activeIndex ? 'game-showcase-cover' : undefined"
                      class="game-showcase__image" :src="safeImageUrl(game.coverUrl)" alt="" draggable="false"
                      :loading="index === activeIndex || index === (activeIndex + 1) % games.length ? 'eager' : 'lazy'" decoding="async"
                    >
                    <div v-else :data-testid="index === activeIndex ? 'game-showcase-empty-cover' : undefined" class="game-showcase__empty-cover">
                      <ContentCoverPlaceholder kind="game" :title="game.title" />
                    </div>
                  </div>
                </Transition>
                <div data-testid="game-showcase-scrim" class="game-showcase__scrim" aria-hidden="true" />
                <NuxtLink :to="detailHref" :aria-label="activeGame.title" data-testid="game-showcase-cover-link" class="game-showcase__cover-link" />
              </div>
              <div class="game-showcase__overlay">
                <div class="game-showcase__story" :aria-live="hovered || focused || reducedMotion || autoplayPaused ? 'polite' : 'off'" aria-atomic="true">
                  <h2 :id="featureId + '-title'" data-testid="game-showcase-title" class="game-showcase__title line-clamp-2 text-lg font-semibold leading-6">
                    <NuxtLink :to="detailHref" data-testid="game-showcase-title-link">{{ activeGame.title }}</NuxtLink>
                  </h2>
                  <div v-if="activeGame.engine?.trim()" data-testid="game-showcase-identity" class="game-showcase__identity text-xs">
                    <span data-testid="game-showcase-engine" class="inline-flex min-w-0 max-w-full items-center gap-1" :title="`${t('game.detail.engine')}：${activeGame.engine?.trim()}`">
                      <UIcon name="i-lucide-cog" class="size-4 shrink-0" aria-hidden="true" />
                      <span class="sr-only">{{ t('game.detail.engine') }}</span>
                      <span class="min-w-0 max-w-64 truncate">{{ activeGame.engine?.trim() }}</span>
                    </span>
                  </div>
                  <div v-if="activeGame.tags.length" data-carousel-swipe-ignore class="game-showcase__tags" @keydown.stop @pointerenter="onControlEnter" @pointerleave="hovered = false">
                    <ContentCardTags :key="activeGame.id" :tags="activeGame.tags" @open-change="tagsOpen = $event" />
                  </div>
                  <p v-if="activeGame.editorRecommendation?.trim()" data-testid="game-showcase-summary" class="game-showcase__summary text-xs leading-5">
                    {{ activeGame.editorRecommendation.trim() }}
                  </p>
                  <div class="game-showcase__footer ui-carousel-action">
                    <NuxtLink :to="detailHref" data-testid="game-showcase-link" data-carousel-swipe-ignore class="game-showcase__action text-sm font-semibold" @pointerenter="onControlEnter" @pointerleave="hovered = false">
                      {{ t('pages.games.shelves.popular.viewGame') }}<UIcon name="i-lucide-gamepad-2" class="size-4 shrink-0" aria-hidden="true" /><md-ripple />
                    </NuxtLink>
                    <div class="game-showcase__details">
                      <div data-testid="game-showcase-meta" class="game-showcase__meta text-xs">
                        <span class="game-showcase__publisher" :title="t('pages.games.shelves.popular.publisherLabel') + ' · ' + activeGame.author">
                          <ContentPublisherAvatar :src="activeGame.avatarUrl" loading="eager" />
                          <span class="truncate">{{ activeGame.author }}</span>
                        </span>
                      </div>
                      <div data-testid="game-showcase-stats" class="game-showcase__stats text-xs">
                        <span><UIcon name="i-lucide-eye" class="size-3.5" /><strong class="tabular-nums">{{ activeGame.views }}</strong>{{ t('pages.games.shelves.popular.viewsLabel') }}</span>
                        <span><UIcon name="i-lucide-heart" class="size-3.5" /><span class="tabular-nums">{{ activeGame.likes }}</span>{{ t('pages.games.shelves.popular.likesLabel') }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
            <div v-if="loading || games.length > 1" class="game-showcase__controls ui-carousel-controls" @pointerenter="onControlEnter" @pointerleave="hovered = false">
              <div v-if="loading" class="ef-shimmer h-10 w-20 rounded-full" aria-hidden="true" />
              <CarouselPagination v-else :show-indicators="false" :label="t('pages.games.shelves.popular.otherSelections')" :autoplay-paused="autoplayPaused" :show-pause-toggle="!loading && games.length > 1 && !reducedMotion" @toggle-pause="toggleAutoplayPause">
                <template #previous>
                  <IconButton data-testid="game-showcase-previous" :label="t('pages.games.shelves.popular.previous')" icon="i-lucide-chevron-left" @click="move(-1)" />
                </template>
                <template #next>
                  <IconButton data-testid="game-showcase-next" :label="t('pages.games.shelves.popular.next')" icon="i-lucide-chevron-right" @click="move(1)" />
                </template>
              </CarouselPagination>
            </div>
          </article>

          <div data-testid="game-mobile-meta" class="game-showcase__mobile-meta text-xs">
            <template v-if="loading">
              <span class="ef-shimmer size-6 shrink-0 rounded-full" /><span class="ef-shimmer h-3 w-20 rounded" /><span class="ef-shimmer ml-auto h-3 w-24 rounded" />
            </template>
            <template v-else-if="activeGame">
              <ContentPublisherAvatar :src="activeGame.avatarUrl" loading="eager" />
              <span class="min-w-0 truncate">{{ activeGame.author }}</span>
              <span class="ml-auto inline-flex shrink-0 items-center gap-3 tabular-nums"><span class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-3.5" />{{ activeGame.views }}</span><span class="inline-flex items-center gap-1"><UIcon name="i-lucide-heart" class="size-3.5" />{{ activeGame.likes }}</span></span>
            </template>
          </div>
        </div>
      </Transition>
      <template v-if="loading">
        <div v-for="side in ['previous', 'next']" :key="side" class="game-showcase__mobile-preview ef-shimmer" :class="`is-${side}`" aria-hidden="true" />
      </template>
      <template v-else>
        <button v-for="item in mobilePreviews" :key="item.side" type="button" data-testid="game-mobile-preview" class="game-showcase__mobile-preview" :class="`is-${item.side}`" :aria-label="t('pages.games.shelves.popular.selectGame', { title: item.game.title })" @click="selectGame(item.index)">
          <Transition name="game-preview-cover" :css="!reducedMotion">
            <div :key="item.game.id" class="game-showcase__preview-artwork">
              <img v-if="hasCover(item.game)" v-image-failure="markCoverFailed" :src="safeImageUrl(item.game.coverUrl)" alt="" class="h-full w-full object-cover" loading="lazy">
              <ContentCoverPlaceholder v-else kind="game" :title="item.game.title" />
            </div>
          </Transition>
          <span class="game-showcase__preview-title line-clamp-2 text-sm font-semibold">{{ item.game.title }}</span>
        </button>
      </template>

      <div v-if="loading || games.length > 1" class="game-showcase__sidebar" @pointerenter="onControlEnter" @pointerleave="hovered = false">
        <div ref="choices" data-testid="game-showcase-choices" class="game-showcase__choices" role="group" :aria-label="t('pages.games.shelves.popular.otherSelections')">
          <template v-if="loading">
            <div v-for="index in 6" :key="index" data-testid="game-showcase-choice-skeleton" class="game-showcase__choice" aria-hidden="true">
              <div class="game-showcase__choice-media ef-shimmer" /><div class="ef-shimmer h-8 w-2/3 rounded" />
            </div>
          </template>
          <button
            v-for="(game, index) in loading ? [] : games" :key="game.id" type="button" data-testid="game-showcase-choice" data-game-choice
            class="game-showcase__choice" :class="{ 'is-active': index === activeIndex }" :title="game.title"
            :aria-label="t('pages.games.shelves.popular.selectGame', { title: game.title })" :aria-pressed="index === activeIndex"
            :aria-controls="featureId" :tabindex="index === activeIndex ? 0 : -1"
            @click="selectGame(index)" @focus="selectGame(index)"
          >
            <CarouselProgress v-if="index === activeIndex" :progress="autoplayProgress" class="game-showcase__choice-progress" />
            <span class="game-showcase__choice-media">
              <img v-if="hasCover(game)" v-image-failure="markCoverFailed" :src="safeImageUrl(game.coverUrl)" alt="" draggable="false" loading="lazy">
              <ContentCoverPlaceholder v-else kind="game" :title="game.title" />
            </span>
            <span class="game-showcase__choice-title text-xs font-medium">{{ game.title }}</span>
            <md-ripple />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style src="../../../assets/css/game-feature-showcase.css" />
