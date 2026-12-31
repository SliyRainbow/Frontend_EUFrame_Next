<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  text?: string | null
  loading?: boolean
}>(), { text: '', loading: false })
const summary = computed(() => props.text?.trim() ?? '')
</script>

<template>
  <p
    v-if="loading || summary"
    class="min-w-0 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
    :class="loading ? 'flex h-10 flex-col justify-center gap-2' : 'line-clamp-2 [overflow-wrap:anywhere]'"
    :aria-hidden="loading ? true : undefined"
  >
    <template v-if="loading">
      <span class="ef-shimmer block h-3 w-full rounded-[var(--md-sys-shape-extra-large)]" />
      <span class="ef-shimmer block h-3 w-4/5 rounded-[var(--md-sys-shape-extra-large)]" />
    </template>
    <template v-else>
      {{ summary }}
    </template>
  </p>
</template>
