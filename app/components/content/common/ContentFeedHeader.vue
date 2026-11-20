<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRouter } from '#imports'
import type { ContentType } from '../../../features/content/api/content-taxonomy'
import { useContentDiscovery, type ContentDiscoveryOrder } from '../../../composables/content/useContentDiscovery'
import { useContentTaxonomyCatalog } from '../../../composables/content/useContentTaxonomyCatalog'

const props = defineProps<{ type: ContentType; refreshing?: boolean }>()
const emit = defineEmits<{ navigate: []; refresh: [event: MouseEvent] }>()
const { t, locale } = useI18n()
const router = useRouter()
const { category, sort, section } = useContentDiscovery(props.type)
const { catalog } = useContentTaxonomyCatalog()
const categories = computed(() => catalog.value.dimensions
  .filter(dimension => dimension.articleType === props.type && dimension.active)
  .flatMap(dimension => dimension.terms.filter(term => term.active))
  .filter((term, index, terms) => terms.findIndex(item => item.key === term.key) === index))
const categoryLinks = computed(() => [
  { key: '', label: t('contentDiscovery.allCategories') },
  ...categories.value.map(term => ({ key: term.key, label: locale.value.startsWith('zh') ? term.nameZh : (term.nameEn || term.nameZh) }))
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
  <header data-testid="content-feed-header" class="space-y-3">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <h2 data-testid="content-feed-heading" class="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">{{ t(`contentDiscovery.titles.${type}`) }}</h2>
        <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`contentDiscovery.descriptions.${type}`) }}</p>
      </div>
      <div class="flex max-w-full shrink-0 flex-wrap self-start items-center gap-2">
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
    </div>
    <nav v-if="categories.length" class="flex min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none]" :aria-label="t('contentDiscovery.categories')" data-testid="content-feed-categories">
      <NuxtLink v-for="link in categoryLinks" :key="link.key" v-slot="{ href }" :to="destination(link.key)" custom>
        <a
          :href="href ?? undefined"
          :data-testid="`content-feed-category-${link.key || 'all'}`"
          :aria-current="category === link.key ? 'page' : undefined"
          class="content-feed-category"
          :class="{ 'is-active': category === link.key }"
          @click="navigate($event, destination(link.key))"
        >{{ link.label }}</a>
      </NuxtLink>
    </nav>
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
