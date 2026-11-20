<script setup lang="ts">
import EmptyState from '../../components/ui/EmptyState.vue'
import { computed, ref, watch } from 'vue'
import { useAsyncData, useI18n, useRequestFetch, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { fetchDocumentCategories, fetchDocuments } from '../../features/content/api/documentation'
import type { Fetcher } from '../../services/http'
import { useSeo } from '../../composables/ui/useSeo'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
const keyword = computed(() => typeof route.query.q === 'string' ? route.query.q.slice(0, 100) : '')
const categoryId = computed(() => typeof route.query.category === 'string' && /^\d+$/.test(route.query.category) ? route.query.category : '')
const page = computed(() => Math.max(1, Math.min(10000, Number(route.query.page) || 1)))
const search = ref(keyword.value)
watch(keyword, value => { search.value = value })
const { data, status, error, refresh } = await useAsyncData(
  () => `documentation:${keyword.value}:${categoryId.value}:${page.value}`,
  async (_app, context) => {
    const options = { apiBase, fetcher, signal: context.signal }
    const [categories, documents] = await Promise.all([fetchDocumentCategories(options), fetchDocuments({ keyword: keyword.value, categoryId: categoryId.value || undefined, page: page.value, size: 30 }, options)])
    return { categories, documents }
  },
  { lazy: true }
)
const loading = computed(() => status.value === 'pending' || (status.value === 'idle' && !data.value))
const showFilters = computed(() => Boolean(data.value && (data.value.documents.totalElements > 0 || keyword.value.trim() || categoryId.value)))
function navigate(category = categoryId.value, targetPage = 1) {
  return router.push({ path: '/docs', query: { q: search.value.trim() || undefined, category: category || undefined, page: targetPage === 1 ? undefined : targetPage } })
}
useSeo({ title: () => t('documentation.title'), description: () => t('documentation.subtitle') })
</script>

<template>
  <div data-testid="documentation-index" class="documentation-index w-full space-y-5 py-2">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div class="space-y-1.5">
        <h1 class="text-2xl font-bold">{{ t('documentation.title') }}</h1>
        <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('documentation.subtitle') }}</p>
      </div>
      <form class="documentation-search flex w-full items-center gap-2 sm:w-[26rem]" @submit.prevent="navigate()">
        <div class="relative min-w-0 flex-1">
          <UIcon name="i-lucide-search" class="pointer-events-none absolute left-4 top-3 size-5 text-[var(--md-sys-color-on-surface-variant)]" />
          <input v-model="search" data-testid="documentation-search" type="search" maxlength="100" :aria-label="t('documentation.search')" :placeholder="t('documentation.search')" class="h-11 w-full min-w-0 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] pl-11 pr-4 text-sm outline-[var(--md-sys-color-primary)]">
        </div>
        <md-filled-button type="submit" class="shrink-0">{{ t('documentation.searchAction') }}</md-filled-button>
      </form>
    </header>
    <div class="space-y-4">
      <div v-if="loading && !data" class="flex flex-wrap gap-2" aria-hidden="true">
        <span v-for="item in 5" :key="item" class="ef-shimmer h-10 w-24 rounded-full" />
      </div>
      <nav v-else-if="showFilters" :aria-label="t('documentation.categories')" class="flex flex-wrap gap-2">
        <button type="button" :aria-pressed="!categoryId" class="min-h-10 rounded-full px-4 text-sm" :class="!categoryId ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' : 'hover:bg-[var(--md-sys-color-surface-container-high)]'" @click="navigate('')">{{ t('documentation.all') }}</button>
        <button v-for="category in data?.categories" :key="category.id" type="button" :aria-pressed="categoryId === category.id" class="min-h-10 rounded-full px-4 text-sm" :class="categoryId === category.id ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' : 'hover:bg-[var(--md-sys-color-surface-container-high)]'" @click="navigate(category.id)">{{ category.title }}</button>
      </nav>
      <main class="min-w-0" :aria-busy="loading">
        <div v-if="loading" data-testid="documentation-catalog-skeleton" role="status" :aria-label="t('documentation.loading')">
          <ul class="documentation-grid pointer-events-none" aria-hidden="true">
            <li v-for="item in (data?.documents.content.length || 9)" :key="item" class="documentation-entry p-4">
              <div class="mb-2 flex h-4 items-center"><div class="ef-shimmer h-3 w-20 rounded-full" /></div>
              <div class="flex h-6 items-center"><div class="ef-shimmer h-4 w-2/3 rounded-full" /></div>
              <div class="mt-1.5 flex h-6 items-center"><div class="ef-shimmer h-3 w-full rounded-full" /></div>
              <div class="flex h-6 items-center sm:hidden"><div class="ef-shimmer h-3 w-4/5 rounded-full" /></div>
            </li>
          </ul>
        </div>
        <LoadErrorState v-else-if="error" data-testid="documentation-load-error" :title="t('documentation.loadErrorTitle')" :message="t('documentation.loadErrorHint')" :retry-label="t('documentation.retry')" @retry="refresh()" />
        <EmptyState v-else-if="!data?.documents.content.length" icon="i-lucide-file-text" :message="t('documentation.empty')" />
        <ul v-else class="documentation-grid">
          <li v-for="document in data.documents.content" :key="document.id" class="min-w-0">
            <NuxtLink :to="`/docs/${document.slug}`" class="documentation-entry group flex h-full items-start gap-3 p-4" data-testid="documentation-entry">
              <div class="min-w-0 flex-1">
                <p class="mb-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ document.categoryTitle }}</p>
                <h2 class="text-base font-semibold leading-6 group-hover:text-[var(--md-sys-color-primary)]">{{ document.title }}</h2>
                <p v-if="document.summary" class="mt-1.5 text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ document.summary }}</p>
              </div>
              <UIcon name="i-lucide-chevron-right" class="mt-6 size-5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
            </NuxtLink>
          </li>
        </ul>
        <div v-if="!loading && data && data.documents.totalPages > 1" class="mt-6 flex justify-between gap-3">
          <button :disabled="page <= 1" class="disabled:opacity-40" @click="navigate(categoryId, page - 1)">{{ t('documentation.previous') }}</button>
          <span>{{ page }} / {{ data.documents.totalPages }}</span>
          <button :disabled="page >= data.documents.totalPages" class="disabled:opacity-40" @click="navigate(categoryId, page + 1)">{{ t('documentation.next') }}</button>
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.documentation-index { container-type: inline-size; }
.documentation-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
.documentation-entry {
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-low);
  overflow-wrap: anywhere;
}
.documentation-entry:hover { background: var(--md-sys-color-surface-container-high); }
@container (min-width: 44rem) {
  .documentation-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (min-width: 72rem) {
  .documentation-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
