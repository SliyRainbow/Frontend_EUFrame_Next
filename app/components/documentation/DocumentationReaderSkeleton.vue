<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()
</script>

<template>
  <div data-testid="documentation-reader-skeleton" role="status" :aria-label="t('documentation.loading')" aria-busy="true" class="mx-auto max-w-7xl pb-3 max-lg:-mx-4 max-lg:-mt-4 max-lg:px-4 sm:max-lg:-mx-5 sm:max-lg:-mt-5 sm:max-lg:px-5 lg:py-3">
    <!-- Mobile sticky context bar skeleton -->
    <div class="-mx-4 mb-4 flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)]/30 px-3 py-2 sm:-mx-5 sm:mb-5 sm:px-5 lg:hidden" aria-hidden="true">
      <div class="flex items-center gap-1.5">
        <div class="ef-shimmer size-9 rounded-full" />
        <div class="ef-shimmer h-8 w-28 rounded-full" />
      </div>
      <div class="ef-shimmer h-8 w-24 rounded-full" />
    </div>

    <div class="grid items-start gap-7 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]" aria-hidden="true">
      <aside class="hidden min-w-0 lg:block">
        <div class="ef-shimmer h-5 w-32 rounded-full" />
        <div class="mt-6 space-y-3">
          <div class="ef-shimmer mb-4 h-4 w-24 rounded-full" />
          <div v-for="item in 4" :key="item" class="ef-shimmer h-10 rounded-xl" />
        </div>
      </aside>
      <div class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)]">
        <div class="space-y-3 bg-[var(--md-sys-color-surface-container-low)] px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-6">
          <div class="ef-shimmer h-4 w-48 rounded-full" />
          <div class="ef-shimmer h-8 w-3/4 rounded-lg sm:h-9" />
          <div class="ef-shimmer h-5 w-full rounded-full" />
        </div>
        <div class="px-5 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-8">
          <div v-for="section in 3" :key="section" class="mb-10 space-y-4 last:mb-0">
            <div class="ef-shimmer mb-6 h-7 w-2/5 rounded-lg" />
            <div v-for="line in 4" :key="line" class="ef-shimmer h-4 rounded-full" :class="line === 4 ? 'w-4/5' : 'w-full'" />
          </div>
        </div>
      </div>
      <aside class="hidden space-y-4 xl:block">
        <div class="ef-shimmer h-4 w-24 rounded-full" />
        <div v-for="item in 5" :key="item" class="ef-shimmer h-4 w-4/5 rounded-full" />
      </aside>
    </div>
  </div>
</template>
