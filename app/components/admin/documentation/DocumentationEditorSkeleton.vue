<script setup lang="ts">
import { useI18n } from '#imports'
const { t } = useI18n()
</script>

<template>
  <div data-testid="documentation-editor-skeleton" role="status" :aria-label="t('documentation.loading')">
    <div class="space-y-5" aria-hidden="true">
      <div class="grid gap-5 sm:grid-cols-2">
        <div v-for="field in 6" :key="field" class="space-y-1.5" :class="field === 1 || field === 6 ? 'sm:col-span-2' : ''">
          <div class="ef-shimmer rounded" :class="field === 6 ? 'h-24' : 'h-14'" />
          <div v-if="field === 1 || field === 2 || field === 6" class="ef-shimmer h-3 rounded-full" :class="field === 2 ? 'w-4/5' : 'ml-auto w-12'" />
        </div>
      </div>
      <div class="space-y-2">
        <div class="ef-shimmer h-5 w-20 rounded-full" />
        <div class="overflow-hidden rounded-lg border border-[var(--md-sys-color-outline-variant)]">
          <div class="grid grid-cols-7 gap-2 border-b border-[var(--md-sys-color-outline-variant)] p-2 sm:flex sm:flex-wrap">
            <div v-for="item in 18" :key="item" class="ef-shimmer size-8 rounded" />
          </div>
          <div class="min-h-[180px] space-y-4 bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:min-h-[240px]">
            <div v-for="line in 5" :key="line" class="ef-shimmer h-4 rounded-full" :class="line === 5 ? 'w-3/5' : 'w-full'" />
          </div>
        </div>
      </div>
      <div class="ef-shimmer h-10 w-32 rounded-full" />
    </div>
  </div>
</template>
