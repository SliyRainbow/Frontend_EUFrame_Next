<script setup lang="ts">
import { computed } from 'vue'

type ContentCoverKind = 'game' | 'gallery' | 'literature'

const props = defineProps<{
  kind: ContentCoverKind
  title: string
}>()

const icon = computed(() => ({
  game: 'i-lucide-gamepad-2',
  gallery: 'i-lucide-image-off',
  literature: 'i-lucide-book-open'
})[props.kind])
</script>

<template>
  <div
    data-testid="content-cover-placeholder"
    class="absolute inset-0 grid place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
    role="img"
    :aria-label="title"
  >
    <span class="grid size-12 place-items-center rounded-md border border-slate-200 bg-white/70 dark:border-slate-700 dark:bg-slate-900/60">
      <UIcon :name="icon" class="size-6" />
    </span>
  </div>
</template>
