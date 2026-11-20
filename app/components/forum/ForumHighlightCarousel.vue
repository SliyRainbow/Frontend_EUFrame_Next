<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import CarouselPagination from '../content/common/CarouselPagination.vue'
import { useCarouselSwipe } from '../../composables/ui/useCarouselSwipe'
import { vImageFailure } from '../../utils/image-failure'
import type { ForumHighlight } from '../../features/forum/model/forum-highlight'

const props = withDefaults(defineProps<{ items: ForumHighlight[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const active = ref(0)
const stage = ref<HTMLElement | null>(null)
const failedImages = ref(new Set<string>())
const items = computed(() => props.items.slice(0, 5))
const current = computed(() => items.value[active.value])
const multiple = computed(() => items.value.length > 1)
const indicators = computed(() => items.value.map(item => ({ id: item.topicId, label: item.title })))
watch(() => items.value.map(item => `${item.topicId}:${item.coverImage}`).join('|'), () => {
  active.value = 0
  failedImages.value = new Set()
})
function select(index: number) {
  if (props.loading || !items.value.length) return
  const restoreFocus = stage.value?.querySelector('[data-testid="forum-highlight-link"]') === document.activeElement
  active.value = (index + items.value.length) % items.value.length
  if (restoreFocus) void nextTick(() => stage.value?.querySelector<HTMLElement>('[data-testid="forum-highlight-link"]')?.focus({ preventScroll: true }))
}
function position(index: number) {
  const offset = (index - active.value + items.value.length) % items.value.length
  if (offset === 0) return 'active'
  if (offset === 1) return 'next'
  if (offset === items.value.length - 1) return 'previous'
  return 'hidden'
}
const { handlers } = useCarouselSwipe({ enabled: () => multiple.value && !props.loading, onSwipe: direction => select(active.value + direction) })
function imageFailed(id: string) { failedImages.value = new Set([...failedImages.value, id]) }
</script>

<template>
  <section v-if="loading || items.length" class="forum-highlights" :class="{ 'forum-highlights--single': !loading && !multiple }" data-testid="forum-highlights" :aria-label="t('forum.highlight.heading')" aria-roledescription="carousel">
    <div v-if="loading" class="forum-highlights__stage" data-testid="forum-highlights-skeleton" aria-hidden="true">
      <div v-for="side in ['previous', 'next', 'active']" :key="side" class="forum-highlights__card ef-shimmer" :data-position="side" />
    </div>
    <div v-else ref="stage" class="forum-highlights__stage" v-bind="handlers" @keydown.left.prevent="select(active - 1)" @keydown.right.prevent="select(active + 1)">
      <article v-for="(item, index) in items" :key="item.topicId" class="forum-highlights__card" :data-position="position(index)" :aria-hidden="index !== active" :inert="position(index) === 'hidden' || undefined" data-testid="forum-highlight-card">
        <img v-if="item.coverImage && !failedImages.has(item.topicId)" v-image-failure="() => imageFailed(item.topicId)" :src="item.coverImage" alt="" width="1200" height="400" :loading="index === 0 ? 'eager' : 'lazy'" draggable="false">
        <div v-else class="forum-highlights__placeholder" aria-hidden="true"><UIcon name="i-lucide-messages-square" /></div>
        <div class="forum-highlights__scrim" />
        <div class="forum-highlights__copy">
          <p class="forum-highlights__eyebrow">{{ item.boardName || t('forum.highlight.heading') }}</p>
          <h2>{{ item.title }}</h2>
          <p v-if="item.recommendation" class="forum-highlights__recommendation">{{ item.recommendation }}</p>
        </div>
        <NuxtLink v-if="index === active" :to="`/community/topic/${item.topicId}`" class="forum-highlights__target" :aria-label="item.title" data-testid="forum-highlight-link" />
        <button v-else type="button" class="forum-highlights__target" tabindex="-1" :aria-label="item.title" @click="select(index)" />
      </article>
    </div>
    <CarouselPagination v-if="loading || multiple" :items="indicators" :active-index="active" :label="t('forum.highlight.heading')" :disabled="loading" item-test-id="forum-highlight-dot" indexed-test-ids class="forum-highlights__pagination" @select="select">
      <template #previous><button type="button" class="forum-highlights__arrow" :disabled="loading" :aria-label="t('forum.highlight.previous')" data-testid="forum-highlight-previous" @click="select(active - 1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button></template>
      <template #next><button type="button" class="forum-highlights__arrow" :disabled="loading" :aria-label="t('forum.highlight.next')" data-testid="forum-highlight-next" @click="select(active + 1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button></template>
    </CarouselPagination>
    <span v-if="current" class="sr-only" aria-live="polite" aria-atomic="true">{{ current.title }}</span>
  </section>
</template>

<style scoped>
.forum-highlights { container: forum-highlights / inline-size; }
.forum-highlights__stage { position: relative; height: clamp(18rem, 30cqw, 24rem); overflow: hidden; touch-action: pan-y pinch-zoom; }
.forum-highlights__card { position: absolute; inset: 0 10%; overflow: hidden; isolation: isolate; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-high); transition: transform 350ms var(--md-motion-emphasized, ease), opacity 350ms ease; }
.forum-highlights__card[data-position="active"] { z-index: 3; transform: translateX(0); }
.forum-highlights__card[data-position="previous"] { z-index: 1; transform: translateX(-18%) scale(0.88); opacity: 0.65; }
.forum-highlights__card[data-position="next"] { z-index: 1; transform: translateX(18%) scale(0.88); opacity: 0.65; }
.forum-highlights__card:not([data-position="active"]) .forum-highlights__copy { opacity: 0; }
.forum-highlights__card[data-position="hidden"] { visibility: hidden; opacity: 0; }
.forum-highlights__card > img { position: absolute; width: 100%; height: 100%; object-fit: cover; }
.forum-highlights__placeholder { position: absolute; inset: 0; display: flex; align-items: center; justify-content: flex-end; padding: 2rem; color: var(--md-sys-color-primary); background: var(--md-sys-color-primary-container); }
.forum-highlights__placeholder :deep(svg) { width: 9rem; height: 9rem; opacity: 0.2; }
.forum-highlights__scrim { position: absolute; inset: 0; background: linear-gradient(0deg, rgb(0 0 0 / 78%), rgb(0 0 0 / 25%) 70%, transparent); }
.forum-highlights__copy { position: absolute; inset: auto 1.5rem 1.5rem; color: white; }
.forum-highlights__eyebrow { margin-bottom: 0.375rem; font-size: 0.75rem; opacity: 0.85; }
.forum-highlights__copy h2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 1.5rem; line-height: 1.35; font-weight: 600; overflow-wrap: anywhere; }
.forum-highlights__recommendation { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; margin-top: 0.5rem; font-size: 0.875rem; }
.forum-highlights__target { position: absolute; inset: 0; border-radius: inherit; }
.forum-highlights__target:focus-visible { outline: 3px solid var(--md-sys-color-primary); outline-offset: -4px; }
.forum-highlights__pagination { margin-top: 0.375rem; }
.forum-highlights__arrow { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: var(--md-sys-shape-full); }
.forum-highlights__arrow:focus-visible { outline: 2px solid var(--md-sys-color-primary); }
.forum-highlights--single .forum-highlights__card { inset-inline: 0; }
@container forum-highlights (max-width: 40rem) {
  .forum-highlights__stage { height: clamp(12.5rem, 55cqw, 15rem); }
  .forum-highlights__card { inset-inline: 0 7%; }
  .forum-highlights__card[data-position="next"] { transform: translateX(102%); opacity: 1; }
  .forum-highlights__card[data-position="previous"] { transform: translateX(-102%); opacity: 1; }
  .forum-highlights__copy { inset: auto 1rem 1rem; }
  .forum-highlights__copy h2 { font-size: 1.125rem; }
  .forum-highlights__recommendation { -webkit-line-clamp: 2; font-size: 0.75rem; }
}
@media (prefers-reduced-motion: reduce) { .forum-highlights__card { transition: none; } }
</style>
