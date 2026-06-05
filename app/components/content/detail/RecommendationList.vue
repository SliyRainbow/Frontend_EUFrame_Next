<script setup lang="ts">
import { useI18n } from '#imports'
import type { VideoRecommendationDTO } from '../../../services/content/video-detail'

defineProps<{
  items: VideoRecommendationDTO[]
}>()

const { t } = useI18n()
</script>

<template>
  <section data-testid="recommendation-list" class="rounded-xl border border-slate-100 bg-white p-5 shadow-md dark:border-slate-800 dark:bg-slate-900">
    <h2 class="mb-4 text-base font-bold text-slate-900 dark:text-slate-100">{{ t('video.detail.recommendations.title') }}</h2>
    <div class="space-y-4">
      <article v-for="item in items" :key="item.id" class="flex gap-3">
        <div class="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
          <img v-if="item.coverUrl" data-testid="recommendation-cover-image" class="h-full w-full object-cover" :src="item.coverUrl" :alt="item.title">
          <div v-else data-testid="recommendation-cover-fallback" class="grid h-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <UIcon name="i-lucide-image-off" class="size-5" />
          </div>
          <span class="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-xs text-white">{{ item.duration }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">{{ item.title }}</h3>
          <p class="mt-1.5 truncate text-xs text-slate-400">{{ item.uploader }} · {{ item.views }}</p>
        </div>
      </article>
    </div>
  </section>
</template>
