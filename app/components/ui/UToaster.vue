<script setup lang="ts">
import { useToast } from '../../composables/ui/useToast'

const { toasts, remove } = useToast()
</script>

<template>
  <TransitionGroup tag="section" name="md3-toast" class="md3-toast-region" aria-live="polite">
    <article v-for="toast in toasts" :key="toast.id" class="md3-toast" @click="remove(toast.id)">
      <div class="md3-toast__title">{{ toast.title }}</div>
      <div v-if="toast.description" class="md3-toast__description">{{ toast.description }}</div>
    </article>
  </TransitionGroup>
</template>

<style scoped>
.md3-toast-enter-active { transition: opacity var(--ui-duration-standard) var(--md-motion-emphasized-decelerate), transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
.md3-toast-leave-active { transition: opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate), transform var(--ui-duration-exit) var(--md-motion-emphasized-accelerate); }
.md3-toast-move { transition: transform var(--ui-duration-standard) var(--md-motion-emphasized); }
.md3-toast-enter-from, .md3-toast-leave-to { opacity: 0; transform: translateY(12px); }
@media (prefers-reduced-motion: reduce) {
  .md3-toast-enter-active,
  .md3-toast-leave-active,
  .md3-toast-move { transition: opacity var(--ui-duration-reduced) linear; }
  .md3-toast-enter-from,
  .md3-toast-leave-to { transform: none; }
}
</style>
