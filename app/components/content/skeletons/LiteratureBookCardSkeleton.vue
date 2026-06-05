<script setup lang="ts">
/**
 * 文学横版书卡骨架：贴近 [LiteratureBookCard](../cards/LiteratureBookCard.vue)。
 * 左封面（3:4 宽 20/24）+ 右四段堆叠（标题 / 简介两行 / meta / tag）。
 */
</script>

<template>
  <article
    class="flex gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
    aria-hidden="true"
  >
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
  </article>
</template>
