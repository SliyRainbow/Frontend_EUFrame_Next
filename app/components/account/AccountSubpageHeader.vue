<script setup lang="ts">
/**
 * 账户中心内页的页头：返回 + 标题 + 一句说明。
 *
 * 内页是从某一页的入口点进来的（推荐设置里的「兴趣标签」「不想看的内容」），返回的是那一页，
 * 不是浏览器的上一页——从首页卡片上的「管理」直接进来的，也回得到推荐设置。
 */
defineProps<{
  backTo: string
  /** 返回按钮的说明，给读屏软件和悬停提示 */
  backLabel: string
  title: string
  description?: string
}>()
</script>

<template>
  <header class="space-y-1.5">
    <div class="flex items-center gap-1">
      <NuxtLink
        :to="backTo"
        data-testid="account-subpage-back"
        :aria-label="backLabel"
        :title="backLabel"
        class="-ml-2 grid size-9 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-surface-container)]"
      >
        <UIcon name="i-lucide-arrow-left" class="size-5" />
      </NuxtLink>
      <h1 class="min-w-0 truncate text-xl font-bold text-[var(--md-sys-color-on-surface)]">
        {{ title }}
      </h1>
    </div>
    <p v-if="description" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ description }}
    </p>
  </header>
</template>
