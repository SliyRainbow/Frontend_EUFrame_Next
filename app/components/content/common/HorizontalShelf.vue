<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { gsap } from 'gsap'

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
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollBy({ left: direction * Math.max(element.clientWidth * 0.8, 240), behavior: reduced ? 'auto' : 'smooth' })
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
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

  if (prefersReducedMotion()) {
    shelfEntering.value = false
    return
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
  if (revealTargets.length) {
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
</script>

<template>
  <section class="min-w-0" :aria-label="ariaLabel || title" data-testid="horizontal-shelf">
    <header class="mb-4 flex items-end justify-between gap-4">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-slate-950">{{ title }}</h2>
        <p v-if="subtitle" class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ subtitle }}</p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <slot v-if="!headerOnly" name="actions" />
        <div v-if="!headerOnly" class="hidden items-center gap-2 sm:flex">
          <button type="button" class="shelf-arrow" :disabled="!canPrevious" :aria-label="`${title}: previous`" data-testid="shelf-previous" @click="move(-1)">
            <UIcon name="i-lucide-chevron-left" class="size-4" />
          </button>
          <button type="button" class="shelf-arrow" :disabled="!canNext" :aria-label="`${title}: next`" data-testid="shelf-next" @click="move(1)">
            <UIcon name="i-lucide-chevron-right" class="size-4" />
          </button>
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
        <div class="rounded-2xl border border-red-200 bg-red-50 px-5 py-8 text-center text-sm text-red-700 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-200" data-testid="shelf-error" role="alert" />
      </slot>
      <slot v-else-if="empty" name="empty">
        <div class="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center text-sm text-slate-400 dark:border-slate-800" data-testid="shelf-empty" />
      </slot>
      <div v-else ref="scroller" class="shelf-scroll flex gap-4 overflow-x-auto overscroll-x-contain pb-3" :class="shelfEntering ? 'shelf-items-entering' : ''" data-testid="shelf-scroller" tabindex="0" @scroll.passive="updateBoundaries">
        <slot />
        <slot name="end" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.shelf-scroll{scroll-snap-type:x mandatory;scrollbar-width:none;-ms-overflow-style:none}.shelf-scroll::-webkit-scrollbar{display:none}.shelf-scroll>:deep(*){scroll-snap-align:start}.shelf-arrow{display:grid;height:2.25rem;width:2.25rem;place-items:center;border-radius:9999px;background:var(--md-sys-color-surface-container-high);color:var(--md-sys-color-on-surface-variant);transition:background-color .2s,color .2s,opacity .2s}.shelf-arrow:hover:not(:disabled){background:var(--md-sys-color-secondary-container);color:var(--md-sys-color-on-secondary-container)}.shelf-arrow:disabled{cursor:not-allowed;opacity:.35}.shelf-items-entering>:deep(*){opacity:0}@media(prefers-reduced-motion:reduce){.shelf-arrow{transition:none}.shelf-scroll{scroll-behavior:auto}}
</style>
