<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import HorizontalShelf from '../common/HorizontalShelf.vue'
import ContentRecommendationCard from './ContentRecommendationCard.vue'
import type { ContentRecommendationItem } from '../../../types/content'

const props = withDefaults(defineProps<{
  items: ContentRecommendationItem[]
  layout?: 'stack' | 'horizontal'
  titleKey?: string
  subtitleKey?: string
  loading?: boolean
}>(), {
  layout: 'stack',
  titleKey: 'recommendations.title',
  subtitleKey: 'recommendations.subtitle'
})
const { t } = useI18n()
const title = computed(() => t(props.titleKey))
const subtitle = computed(() => props.layout === 'horizontal' ? t(props.subtitleKey) : '')
</script>

<template>
  <HorizontalShelf
    v-if="layout === 'horizontal'"
    data-testid="content-recommendation-list"
    :title="title"
    :subtitle="subtitle"
  >
    <template v-if="loading && !items.length">
      <div v-for="n in 4" :key="n" data-testid="recommendation-skeleton" class="w-56 shrink-0" aria-hidden="true">
        <div class="aspect-video animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div class="mt-2 h-4 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="mt-2 h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </template>
    <ContentRecommendationCard v-for="item in items" v-else :key="`${item.type}:${item.id}`" :item="item" layout="horizontal" />
  </HorizontalShelf>
  <section v-else data-testid="content-recommendation-list" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:sticky xl:top-0">
    <h2 class="mb-4 text-base font-bold text-slate-900 dark:text-slate-100">{{ title }}</h2>
    <div class="space-y-4">
      <template v-if="loading && !items.length">
        <div v-for="n in 3" :key="n" data-testid="recommendation-skeleton" class="flex gap-3" aria-hidden="true">
          <div class="aspect-video w-28 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div class="min-w-0 flex-1 space-y-2"><div class="h-3.5 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div>
        </div>
      </template>
      <ContentRecommendationCard v-for="item in items" v-else :key="`${item.type}:${item.id}`" :item="item" layout="stack" />
    </div>
  </section>
</template>
