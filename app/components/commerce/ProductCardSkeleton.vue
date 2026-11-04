<script setup lang="ts">
/**
 * 商品卡骨架：贴近 [ProductCard](./ProductCard.vue) 的形态。
 * 正方形封面 + 两行标题 + 价格行 + 底部卖家行，让骨架"长得像卡"，
 * 加载完成时不会发生明显的高度跳变。封面比例跟着卡片走——
 * 这里还留着 16:9 的话，每次加载完成整个网格都会往上缩一截。
 */
</script>

<template>
  <div
    data-testid="product-card-skeleton"
    class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-200/60 bg-[var(--md-sys-color-surface-container-low)] dark:border-slate-800/80"
    aria-hidden="true"
  >
    <div class="ef-shimmer aspect-square w-full" />
    <div class="space-y-2 p-3">
      <div class="ef-shimmer h-3.5 w-4/5 rounded-full" />
      <div class="ef-shimmer h-3.5 w-3/5 rounded-full" />
      <!-- 价格行比正文粗：骨架也照着做，否则加载完成时这一行会突然变重 -->
      <div class="ef-shimmer h-4 w-24 rounded-full" />
      <div class="flex items-center gap-2 pt-2">
        <div class="ef-shimmer size-3 rounded-full" />
        <div class="ef-shimmer h-2.5 w-20 rounded-full" />
      </div>
    </div>
  </div>
</template>
