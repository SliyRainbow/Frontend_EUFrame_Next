<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { getLoadedGsap, loadGsap } from '../../../utils/gsap'

const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  loading?: boolean
  empty?: boolean
  error?: boolean
  headerOnly?: boolean
  ariaLabel?: string
  animated?: boolean
}>(), {
  subtitle: '',
  loading: false,
  empty: false,
  error: false,
  headerOnly: false,
  ariaLabel: '',
  animated: false
})

const scroller = ref<HTMLElement | null>(null)
const { t } = useI18n()
const reducedMotion = useReducedMotion()
const canPrevious = ref(false)
const canNext = ref(false)
const shelfEntering = ref(false)
let resizeObserver: ResizeObserver | null = null
let revealTargets: HTMLElement[] = []
let hasRevealed = false

function updateBoundaries() {
  const element = scroller.value
  if (!element) return
  const max = Math.max(0, element.scrollWidth - element.clientWidth)
  canPrevious.value = element.scrollLeft > 2
  canNext.value = element.scrollLeft < max - 2
}

function move(direction: -1 | 1) {
  const element = scroller.value
  if (!element) return
  element.scrollBy({ left: direction * Math.max(element.clientWidth * 0.8, 240), behavior: reducedMotion.value ? 'auto' : 'smooth' })
}

async function revealInitialItems() {
  if (!props.animated || hasRevealed) return
  await nextTick()

  const element = scroller.value
  if (!element) return

  const cards = Array.from(element.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
  if (!cards.length) return

  hasRevealed = true
  revealTargets = cards
  shelfEntering.value = true

  if (reducedMotion.value) {
    shelfEntering.value = false
    return
  }

  let gsap = getLoadedGsap()
  if (!gsap) {
    try {
      gsap = await loadGsap()
    } catch {
      shelfEntering.value = false
      return
    }
  }
  gsap.fromTo(cards, { autoAlpha: 0, x: 24 }, {
    autoAlpha: 1,
    x: 0,
    duration: 0.42,
    delay: 0.4,
    stagger: 0.035,
    ease: 'power3.out',
    onComplete: () => {
      shelfEntering.value = false
      requestAnimationFrame(() => {
        gsap.set(cards, { clearProps: 'opacity,transform,visibility' })
      })
    }
  })
}

onMounted(() => {
  updateBoundaries()
  void revealInitialItems()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(updateBoundaries)
    if (scroller.value) resizeObserver.observe(scroller.value)
  }
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  const gsap = getLoadedGsap()
  if (revealTargets.length && gsap) {
    gsap.killTweensOf(revealTargets)
    gsap.set(revealTargets, { clearProps: 'opacity,transform,visibility' })
  }
})
watch(() => [props.loading, props.empty, props.error], () => {
  void nextTick(() => {
    updateBoundaries()
    void revealInitialItems()
  })
})
watch(reducedMotion, (reduced) => {
  if (!reduced || !revealTargets.length) return
  const gsap = getLoadedGsap()
  gsap?.killTweensOf(revealTargets)
  shelfEntering.value = false
  gsap?.set(revealTargets, { clearProps: 'opacity,transform,visibility' })
})
</script>

<template>
  <section class="min-w-0" :aria-label="ariaLabel || title" data-testid="horizontal-shelf">
    <header class="mb-4 flex items-end justify-between gap-4">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-slate-950">
          {{ title }}
        </h2>
        <p v-if="subtitle" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {{ subtitle }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <slot v-if="!headerOnly" name="actions" />
        <div v-if="!headerOnly" class="hidden items-center gap-2 sm:flex">
          <IconButton :disabled="loading || !canPrevious" :label="`${title}: ${t('common.pagination.prev')}`" data-testid="shelf-previous" icon="i-lucide-chevron-left" @click="move(-1)" />
          <IconButton :disabled="loading || !canNext" :label="`${title}: ${t('common.pagination.next')}`" data-testid="shelf-next" icon="i-lucide-chevron-right" @click="move(1)" />
        </div>
      </div>
    </header>

    <template v-if="!headerOnly">
      <slot v-if="loading" name="skeleton">
        <div class="flex gap-4 overflow-hidden" data-testid="shelf-skeleton">
          <div v-for="index in 6" :key="index" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
            <div class="ef-shimmer aspect-square rounded-xl" />
            <div class="ef-shimmer mt-2 h-4 rounded" />
            <div class="ef-shimmer mt-2 h-3 w-2/3 rounded" />
          </div>
        </div>
      </slot>
      <slot v-else-if="error" name="error">
        <LoadErrorState compact :retryable="false" data-testid="shelf-error" />
      </slot>
      <slot v-else-if="empty" name="empty">
        <EmptyState compact data-testid="shelf-empty" />
      </slot>
      <div v-else ref="scroller" class="shelf-scroll flex gap-4 overflow-x-auto overscroll-x-contain pb-3" :class="shelfEntering ? 'shelf-items-entering' : ''" data-testid="shelf-scroller" tabindex="0" @scroll.passive="updateBoundaries">
        <slot />
        <slot name="end" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.shelf-scroll { scroll-snap-type: x mandatory; scrollbar-width: none; }
.shelf-scroll::-webkit-scrollbar { display: none; }
.shelf-scroll > :deep(*) { scroll-snap-align: start; }
.shelf-items-entering > :deep(*) { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .shelf-scroll { scroll-behavior: auto; }
}
</style>
