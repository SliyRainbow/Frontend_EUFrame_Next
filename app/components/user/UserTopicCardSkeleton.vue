<template>
  <div
    data-testid="user-topic-card-skeleton"
    aria-hidden="true"
    class="flex h-full flex-col justify-between gap-4 rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] p-5 dark:bg-[var(--md-sys-color-surface-container-high)]"
  >
    <div class="space-y-3">
      <div class="flex items-center gap-2.5">
        <div class="ef-shimmer size-8 shrink-0 rounded-xl" />
        <div class="ef-shimmer h-3.5 w-28 rounded-full" />
        <div class="ef-shimmer ml-auto h-6 w-14 rounded-full" />
      </div>
      <div class="space-y-2">
        <div class="ef-shimmer h-5 w-3/4 rounded-full" />
        <div class="ef-shimmer h-3.5 w-full rounded-full" />
        <div class="ef-shimmer h-3.5 w-2/3 rounded-full" />
      </div>
    </div>
    <div class="flex items-center justify-between gap-2 pt-1">
      <div class="ef-shimmer h-6 w-16 rounded-full" />
      <div class="flex items-center gap-2">
        <div class="ef-shimmer h-6 w-12 rounded-full" />
        <div class="ef-shimmer h-7 w-14 rounded-full" />
      </div>
    </div>
  </div>
</template>
