<script setup lang="ts">
withDefaults(defineProps<{ plain?: boolean }>(), { plain: false })

/**
 * 文学横版书卡骨架：贴近 [LiteratureBookCard](../cards/LiteratureBookCard.vue)。
 * 左封面（3:4 宽 20/24）+ 右四段堆叠（标题 / 简介两行 / meta / tag）。
 */
</script>

<template>
  <div
    data-testid="literature-book-card-skeleton"
    class="flex gap-3 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3"
    aria-hidden="true"
  >
    <template v-if="plain">
      <div data-testid="literature-book-card-skeleton-cover" class="ef-shimmer aspect-[3/4] w-20 shrink-0 rounded-[var(--md-sys-shape-extra-large)] sm:w-24" />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <div data-testid="literature-book-card-skeleton-title" class="ef-shimmer h-6 w-3/5 rounded-[var(--md-sys-shape-extra-large)]" />
        <div data-testid="literature-book-card-skeleton-summary" class="ef-shimmer h-10 w-full rounded-[var(--md-sys-shape-extra-large)]" />
        <div data-testid="literature-book-card-skeleton-meta" class="ef-shimmer h-5 w-4/5 rounded-[var(--md-sys-shape-extra-large)]" />
        <div data-testid="literature-book-card-skeleton-tags" class="ef-shimmer mt-auto h-5 w-1/2 rounded-[var(--md-sys-shape-extra-large)]" />
      </div>
    </template>
    <template v-else>
      <div class="ef-shimmer aspect-[3/4] w-20 shrink-0 rounded-md sm:w-24" />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <div class="ef-shimmer h-4 w-3/5 rounded-full" />
        <div class="ef-shimmer h-2.5 w-full rounded-full" />
        <div class="ef-shimmer h-2.5 w-4/5 rounded-full" />
        <div class="mt-auto flex items-center gap-2">
          <div class="ef-shimmer h-2.5 w-12 rounded-full" />
          <div class="ef-shimmer h-2.5 w-10 rounded-full" />
          <div class="ef-shimmer ml-auto h-2.5 w-8 rounded-full" />
        </div>
        <div class="flex items-center gap-1.5">
          <div class="ef-shimmer h-3.5 w-10 rounded-md" />
          <div class="ef-shimmer h-3.5 w-12 rounded-md" />
        </div>
      </div>
    </template>
  </div>
</template>
