<script setup lang="ts">
defineProps<{
  icon: string
  title: string
  description?: string
}>()
</script>

<template>
  <header data-testid="page-header" class="flex flex-wrap items-center justify-between gap-4 py-4 sm:h-20 sm:py-0">
    <div class="flex min-w-0 items-center gap-3">
      <UIcon data-testid="page-header-icon" :name="icon" class="size-6 shrink-0 text-[var(--md-sys-color-primary)]" />
      <div class="flex min-w-0 flex-col">
        <h1 data-testid="page-header-title" class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ title }}
        </h1>
        <p
          v-if="description"
          data-testid="page-header-description"
          class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ description }}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
