<script setup lang="ts">
defineProps<{
  icon: string
  title: string
  description?: string
}>()
</script>

<template>
  <header data-testid="page-header" class="flex items-center justify-between gap-4 py-4 sm:h-20 sm:py-0">
    <div class="flex items-center gap-3">
      <UIcon data-testid="page-header-icon" :name="icon" class="size-6 text-blue-600 dark:text-blue-400" />
      <div class="flex flex-col">
        <h1 data-testid="page-header-title" class="text-lg font-bold text-slate-900 dark:text-slate-100">
          {{ title }}
        </h1>
        <p
          v-if="description"
          data-testid="page-header-description"
          class="text-xs text-slate-500 dark:text-slate-400"
        >
          {{ description }}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
