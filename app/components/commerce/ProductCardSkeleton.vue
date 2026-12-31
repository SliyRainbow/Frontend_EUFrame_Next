<template>
  <div data-testid="product-card-skeleton" class="min-w-0 rounded-[var(--md-sys-shape-medium)] p-1.5" aria-hidden="true">
    <div class="ef-shimmer aspect-square w-full rounded-[var(--md-sys-shape-small)]" />
    <div class="flex flex-col gap-1.5 px-0.5 pb-1 pt-2.5">
      <div class="flex h-[2.625rem] flex-col justify-around">
        <div class="ef-shimmer h-3 w-4/5 rounded-full" /><div class="ef-shimmer h-3 w-3/5 rounded-full" />
      </div>
      <div class="flex h-[1.125rem] items-center">
        <div class="ef-shimmer h-2.5 w-2/3 rounded-full" />
      </div>
      <div class="flex h-7 items-center">
        <div class="ef-shimmer h-5 w-20 rounded-full" />
      </div>
      <div class="mt-0.5 flex h-5 items-center gap-1.5">
        <div class="ef-shimmer size-4 rounded-full" /><div class="ef-shimmer h-2.5 w-20 rounded-full" />
      </div>
    </div>
  </div>
</template>
