<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()
</script>

<template>
  <div
    data-testid="openapi-reference-skeleton"
    role="status"
    :aria-label="t('documentation.loading')"
    aria-busy="true"
    class="mx-auto max-w-7xl pb-3 max-lg:-mx-4 max-lg:-mt-4 max-lg:px-4 sm:max-lg:-mx-5 sm:max-lg:-mt-5 sm:max-lg:px-5 lg:py-3"
  >
    <div class="-mx-4 mb-4 flex items-center gap-1.5 border-b border-[var(--md-sys-color-outline-variant)]/30 px-3 py-2 sm:-mx-5 sm:mb-5 sm:px-5 lg:hidden" aria-hidden="true">
      <div class="ef-shimmer size-9 rounded-full" />
      <div class="ef-shimmer h-8 w-36 rounded-full" />
    </div>

    <div class="grid items-start gap-7 lg:grid-cols-[15rem_minmax(0,1fr)]" aria-hidden="true">
      <aside class="hidden min-w-0 space-y-3 lg:block">
        <div class="ef-shimmer h-5 w-32 rounded-full" />
        <div class="mt-5 space-y-2.5">
          <div class="ef-shimmer mb-3 h-4 w-24 rounded-full" />
          <div v-for="item in 8" :key="item" class="ef-shimmer h-9 rounded-xl" />
        </div>
      </aside>
      <div class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)]">
        <div class="space-y-3 bg-[var(--md-sys-color-surface-container-low)] px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-6">
          <div class="ef-shimmer h-6 w-40 rounded-full" />
          <div class="ef-shimmer h-8 w-64 rounded-lg sm:h-9 sm:w-72" />
          <div class="ef-shimmer h-5 w-full max-w-xl rounded-full" />
        </div>
        <div class="space-y-5 px-5 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-8">
          <div class="ef-shimmer h-11 w-full rounded-full" />
          <div v-for="item in 6" :key="item" class="ef-shimmer h-14 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  </div>
</template>
