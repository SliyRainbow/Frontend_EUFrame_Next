<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRouter } from '#imports'
import type { ContentType } from '../../../features/content/api/taxonomy'
import { useContentDiscovery, type ContentDiscoveryOrder } from '../../../composables/content/useContentDiscovery'
import { useContentTaxonomyCatalog } from '../../../composables/content/useContentTaxonomyCatalog'
import { useViewportPinnedBar } from '../../../composables/ui/useViewportPinnedBar'
import { useScrollPaddingOffset } from '../../../composables/ui/useScrollPadding'

const props = defineProps<{
  type: ContentType
  refreshing?: boolean
  stuck?: boolean
}>()
const emit = defineEmits<{ navigate: [], refresh: [event: MouseEvent] }>()
const { t, locale } = useI18n()
const router = useRouter()
const headerRef = ref<HTMLElement | null>(null)
const headerSpacerRef = ref<HTMLElement | null>(null)
const {
  isPinned: headerPinned,
  pinnedStyle: headerPinnedStyle,
  spacerStyle: headerSpacerStyle
} = useViewportPinnedBar(headerRef, headerSpacerRef, {
  fullBleed: true,
  pinAtRest: false
})
useScrollPaddingOffset(headerRef, { active: () => Boolean(props.stuck) })
const { category, sort, section } = useContentDiscovery(props.type)
const { catalog } = useContentTaxonomyCatalog()
const categories = computed(() => catalog.value.terms
  .filter(term => term.articleType === props.type && term.active && term.parentId === null)
  .filter((term, index, terms) => terms.findIndex(item => item.key === term.key) === index))
const categoryLinks = computed(() => [
  { key: '', label: t('contentDiscovery.allCategories'), icon: null as string | null },
  ...categories.value.map(term => ({
    key: term.key,
    label: locale.value.startsWith('zh') ? term.nameZh : (term.nameEn || term.nameZh),
    icon: term.icon?.trim() || null
  }))
])

function destination(categoryKey = category.value, ordering: ContentDiscoveryOrder = sort.value) {
  return { path: section.path, query: {
    ...(categoryKey ? { category: categoryKey } : {}),
    ...(ordering !== 'recommended' ? { sort: ordering } : {})
  } }
}

async function navigate(event: MouseEvent, target: ReturnType<typeof destination>) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const failure = await router.push(target)
  if (!failure) emit('navigate')
}
</script>

<template>
  <div
    v-show="headerPinned"
    ref="headerSpacerRef"
    data-viewport-pinned-spacer="true"
    aria-hidden="true"
    class="pointer-events-none w-full"
    :style="headerSpacerStyle"
  />
  <header
    ref="headerRef"
    data-testid="content-feed-header"
    :data-stuck="String(Boolean(stuck))"
    :data-viewport-pinned="headerPinned ? 'true' : undefined"
    :data-viewport-pinned-bleed="headerPinned ? 'true' : undefined"
    :style="headerPinnedStyle"
    class="sticky -top-4 z-30 -mx-4 mb-4 bg-[var(--md-sys-color-surface)] px-4 py-2.5 sm:-top-5 sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8"
  >
    <div class="mx-auto flex w-full max-w-[96rem] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div class="flex max-w-full shrink-0 flex-wrap items-center gap-2 sm:order-2 sm:ml-auto">
        <nav class="flex rounded-full bg-[var(--md-sys-color-surface-container)] p-1" :aria-label="t('contentDiscovery.ordering')" data-testid="content-feed-ordering">
          <NuxtLink
            v-for="ordering in (['recommended', 'latest', 'trending'] as const)"
            :key="ordering"
            v-slot="{ href }"
            :to="destination(category, ordering)"
            custom
          >
            <a
              :href="href ?? undefined"
              :data-testid="`content-feed-order-${ordering}`"
              :aria-current="sort === ordering ? 'true' : undefined"
              class="rounded-full px-3 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              :class="sort === ordering ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'"
              @click="navigate($event, destination(category, ordering))"
            >{{ t(`contentDiscovery.${ordering}`) }}</a>
          </NuxtLink>
        </nav>
        <!-- 刷新期间保留键盘焦点，重复激活由事件处理器拦截。 -->
        <button
          type="button"
          data-testid="content-feed-refresh"
          class="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] aria-disabled:opacity-50"
          :aria-disabled="refreshing"
          :aria-busy="refreshing"
          @click="!refreshing && emit('refresh', $event)"
        >
          <UIcon name="i-lucide-refresh-cw" class="size-3.5" :class="{ 'animate-spin': refreshing }" aria-hidden="true" />
          {{ t(sort === 'recommended' ? 'contentDiscovery.shuffle' : 'contentDiscovery.refresh') }}
        </button>
      </div>

      <nav
        v-if="categories.length"
        class="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain py-0.5 [scrollbar-width:none] sm:order-1"
        :aria-label="t('contentDiscovery.categories')"
        data-testid="content-feed-categories"
      >
        <NuxtLink v-for="link in categoryLinks" :key="link.key" v-slot="{ href }" :to="destination(link.key)" custom>
          <a
            :href="href ?? undefined"
            :data-testid="`content-feed-category-${link.key || 'all'}`"
            :aria-current="category === link.key ? 'page' : undefined"
            class="content-feed-category inline-flex items-center gap-1.5"
            :class="{ 'is-active': category === link.key }"
            @click="navigate($event, destination(link.key))"
          ><UIcon v-if="link.icon" :name="link.icon" class="size-3.5 shrink-0" aria-hidden="true" /><span>{{ link.label }}</span></a>
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.content-feed-category {
  flex-shrink: 0;
  border-radius: var(--md-sys-shape-full);
  padding: 0.25rem 0.75rem;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
}
.content-feed-category:hover { background: var(--md-sys-color-surface-container-high); }
.content-feed-category.is-active { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.content-feed-category:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
</style>
