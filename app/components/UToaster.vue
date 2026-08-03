<script setup lang="ts">
import { TransitionGroup } from 'vue'
import { useToast } from '../composables/ui/useToast'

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
.md3-toast-enter-active, .md3-toast-leave-active { transition: opacity 200ms, transform 300ms; }
.md3-toast-enter-from, .md3-toast-leave-to { opacity: 0; transform: translateY(12px); }
</style>
