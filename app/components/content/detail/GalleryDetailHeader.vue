<script setup lang="ts">
import type { GalleryDetailDTO } from '../../../features/content/model/gallery-detail'

defineProps<{ detail: GalleryDetailDTO }>()
</script>

<template>
  <header data-testid="gallery-detail-header" class="space-y-3">
    <!-- 图集主标题 -->
    <h1
      data-testid="gallery-detail-title"
      class="line-clamp-2 text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-100"
    >
      {{ detail.title }}
    </h1>

    <!-- 顶部轻量元数据条（对齐视频与音乐详情页统一视觉规范） -->
    <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
      <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
        GALLERY
      </span>
      <span v-if="detail.publishedAt">{{ detail.publishedAt }}</span>
      <span v-if="detail.views" class="inline-flex items-center gap-1">
        <UIcon name="i-lucide-eye" class="size-4" />
        {{ detail.views }}
      </span>
      <span v-if="detail.likes" class="inline-flex items-center gap-1">
        <UIcon name="i-lucide-thumbs-up" class="size-4" />
        {{ detail.likes }}
      </span>
    </div>

    <!-- 摘要信息（若有） -->
    <p
      v-if="detail.summary"
      data-testid="gallery-detail-summary"
      class="text-sm leading-relaxed text-slate-600 dark:text-slate-400"
    >
      {{ detail.summary }}
    </p>
  </header>
</template>
