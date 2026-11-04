<!-- 动态卡片的占位：与 DynamicCard 同一套外框与缩进，内容到了不会整块跳动。 -->
<template>
  <div
    data-testid="dynamic-card-skeleton"
    class="animate-pulse rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 pb-4 pt-4 sm:px-5"
    aria-hidden="true"
  >
    <div class="flex items-center gap-3">
      <div class="size-10 rounded-full bg-[var(--ef-content-card-media)]" />
      <div class="flex-1 space-y-2">
        <div class="h-3.5 w-28 rounded bg-[var(--ef-content-card-media)]" />
        <div class="h-3 w-40 rounded bg-[var(--ef-content-card-media)]" />
      </div>
    </div>
    <div class="mt-3 flex gap-3 sm:pl-[3.25rem]">
      <div class="aspect-video w-36 shrink-0 rounded-xl bg-[var(--ef-content-card-media)] sm:w-48" />
      <div class="flex-1 space-y-2 py-1">
        <div class="h-3.5 w-full rounded bg-[var(--ef-content-card-media)]" />
        <div class="h-3.5 w-2/3 rounded bg-[var(--ef-content-card-media)]" />
      </div>
    </div>
  </div>
</template>
