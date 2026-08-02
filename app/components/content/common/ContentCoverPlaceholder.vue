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
    class="absolute inset-0 grid place-items-center text-slate-400 dark:text-slate-500"
    role="img"
    :aria-label="title"
  >
    <UIcon :name="icon" class="size-8" />
  </div>
</template>
