<script setup lang="ts">
import { computed } from 'vue'
import type { SocialCardData } from '../../../types/content-cards'

const props = defineProps<{ data: SocialCardData }>()

const avatarStyle = computed(() => {
  const h = props.data.avatarHue
  return { background: `linear-gradient(135deg, hsl(${h} 60% 70%) 0%, hsl(${(h + 30) % 360} 60% 85%) 100%)` }
})

function thumbStyle(hue: number) {
  return { background: `linear-gradient(135deg, hsl(${hue} 70% 78%) 0%, hsl(${(hue + 30) % 360} 70% 88%) 100%)` }
}
</script>

<template>
  <article class="md3-card space-y-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <header class="flex items-center gap-3">
      <div class="size-8 rounded-full" :style="avatarStyle" />
      <p class="text-xs">
        <span data-testid="social-card-user" class="font-bold text-slate-900 dark:text-slate-100">{{ data.user }}</span>
        <span class="mx-2 text-slate-300">·</span>
        <span data-testid="social-card-ago" class="text-slate-500">{{ data.ago }}</span>
      </p>
    </header>

    <div class="space-y-1.5">
      <h2 data-testid="social-card-title" class="text-base font-bold text-slate-900 dark:text-slate-100">
        {{ data.title }}
      </h2>
      <p data-testid="social-card-body" class="line-clamp-3 text-sm text-slate-600 dark:text-slate-300">
        {{ data.body }}
      </p>
    </div>

    <div
      v-if="data.thumbs.length > 0"
      data-testid="social-card-thumbs"
      class="grid grid-cols-4 gap-2"
    >
      <div
        v-for="(hue, idx) in data.thumbs"
        :key="idx"
        data-testid="social-card-thumb"
        class="aspect-square rounded-md"
        :style="thumbStyle(hue)"
      />
    </div>

    <footer class="flex items-center gap-5 text-xs text-slate-400">
      <span data-testid="social-card-likes" class="inline-flex items-center gap-1">
        <UIcon name="i-lucide-thumbs-up" class="size-3.5" />
        {{ data.likes }}
      </span>
      <span data-testid="social-card-comments" class="inline-flex items-center gap-1">
        <UIcon name="i-lucide-message-circle" class="size-3.5" />
        {{ data.comments }}
      </span>
      <span data-testid="social-card-shares" class="inline-flex items-center gap-1">
        <UIcon name="i-lucide-share-2" class="size-3.5" />
        {{ data.shares }}
      </span>
    </footer>
  </article>
</template>
