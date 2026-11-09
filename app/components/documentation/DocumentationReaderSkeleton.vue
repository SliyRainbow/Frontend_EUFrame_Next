<script setup lang="ts">
import { useI18n } from '#imports'
const { t } = useI18n()
</script>

<template>
  <div data-testid="documentation-reader-skeleton" role="status" :aria-label="t('documentation.loading')" aria-busy="true" class="mx-auto grid max-w-7xl items-start gap-7 py-3 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]">
    <aside class="min-w-0" aria-hidden="true">
      <div class="ef-shimmer h-5 w-32 rounded-full" />
      <div class="ef-shimmer mt-5 h-12 rounded-xl lg:hidden" />
      <div class="mt-6 hidden space-y-3 lg:block">
        <div class="ef-shimmer mb-4 h-4 w-24 rounded-full" />
        <div v-for="item in 4" :key="item" class="ef-shimmer h-10 rounded-xl" />
      </div>
    </aside>
    <div class="min-w-0 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-8" aria-hidden="true">
      <div class="mb-8 space-y-4 border-b border-[var(--md-sys-color-outline-variant)] pb-6">
        <div class="ef-shimmer h-10 w-3/4 rounded-lg" />
        <div class="ef-shimmer h-6 w-full rounded-full" />
        <div class="ef-shimmer h-4 w-36 rounded-full" />
        <div class="ef-shimmer h-5 w-24 rounded-full xl:hidden" />
      </div>
      <div v-for="section in 3" :key="section" class="mb-10 space-y-4 last:mb-0">
        <div class="ef-shimmer mb-6 h-7 w-2/5 rounded-lg" />
        <div v-for="line in 4" :key="line" class="ef-shimmer h-4 rounded-full" :class="line === 4 ? 'w-4/5' : 'w-full'" />
      </div>
    </div>
    <aside class="hidden space-y-4 xl:block" aria-hidden="true">
      <div class="ef-shimmer h-4 w-24 rounded-full" />
      <div v-for="item in 5" :key="item" class="ef-shimmer h-4 w-4/5 rounded-full" />
    </aside>
  </div>
</template>
