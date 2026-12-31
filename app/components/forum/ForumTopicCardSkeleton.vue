<template>
  <div data-testid="forum-topic-item-skeleton" class="grid gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 sm:gap-4 sm:p-5" aria-hidden="true">
    <div class="flex items-center gap-2">
      <span class="ef-shimmer size-7 rounded-full" /><span class="ef-shimmer h-3 w-20 rounded" /><span class="ef-shimmer h-3 w-16 rounded" />
    </div>
    <div class="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-4">
      <div class="min-w-0">
        <div class="ef-shimmer h-6 w-3/4 rounded" />
        <div class="ef-shimmer mt-3 h-3 w-full rounded" />
        <div class="ef-shimmer mt-2 h-3 w-2/3 rounded" />
      </div>
      <div class="ef-shimmer aspect-[4/3] rounded-[var(--md-sys-shape-medium)]" />
    </div>
    <div class="flex justify-between gap-4">
      <span class="ef-shimmer h-5 w-20 rounded-full" /><span class="ef-shimmer h-4 w-20 rounded" />
    </div>
  </div>
</template>
