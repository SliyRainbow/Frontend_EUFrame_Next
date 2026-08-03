<script setup lang="ts">
/**
 * 视频页 Hero 骨架：贴近 [video/index.vue](../../../pages/video/index.vue) 第 86-131 行
 * 的真实结构——左侧 1.15fr 的 16:9 大图（含底部暗带 + 标题占位 + 指示点），
 * 右侧 1.85fr 的 6 张小卡 2-3 列网格。
 *
 * 这块骨架的存在是为了消除冷启动时"Hero 凭空冒出来"的版面抖动：
 * 没有它，showContent 翻 true 那一刻 Hero + 网格一起 pop-in，与首屏的卡片
 * 网格骨架风格断裂。
 */
</script>

<template>
  <section data-testid="video-hero-skeleton" class="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1.85fr]" aria-hidden="true">
    <!-- 左侧大轮播占位 -->
    <div class="ef-shimmer relative aspect-video min-h-56 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] lg:aspect-auto lg:h-full">
      <!-- 底部暗带 + 标题占位 + 指示点：贴合 Hero 真实结构 -->
      <div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/50 to-transparent p-4">
        <div class="mt-auto flex h-full flex-col justify-end gap-2">
          <div class="h-3 w-2/5 rounded-full bg-white/40" />
          <div class="h-4 w-3/4 rounded bg-white/60" />
          <div class="mt-1 flex gap-1.5">
            <span v-for="i in 5" :key="i" class="h-1.5 rounded-full bg-white/50" :class="i === 1 ? 'w-5' : 'w-1.5'" />
          </div>
        </div>
      </div>
    </div>

    <!-- 右侧 2-3 列小卡网格：与真实 heroItems 的 grid-cols-2 sm:grid-cols-3 一致 -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div v-for="i in 6" :key="i" class="flex flex-col gap-2 rounded-[var(--md-sys-shape-extra-large)]">
        <div class="ef-shimmer aspect-video w-full rounded-xl" />
        <div class="ef-shimmer h-3 w-full rounded-full" />
        <div class="ef-shimmer h-3 w-3/5 rounded-full" />
      </div>
    </div>
  </section>
</template>
