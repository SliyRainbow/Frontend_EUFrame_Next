<script setup lang="ts">
import { navigateTo, useI18n } from '#imports'
import { useToast, type Md3Toast } from '../../composables/ui/useToast'

const { t } = useI18n()
const { toasts, remove } = useToast()

function triggerAction(toast: Md3Toast) {
  const action = toast.action
  if (!action) return
  remove(toast.id)
  action.onClick?.()
  if (action.to) void navigateTo(action.to)
}
</script>

<template>
  <TransitionGroup tag="section" name="md3-toast" class="md3-toast-region" aria-live="polite">
    <article v-for="toast in toasts" :key="toast.id" role="status" class="md3-toast">
      <div class="md3-toast__content">
        <div class="md3-toast__text">
          <div class="md3-toast__title">
            {{ toast.title }}
          </div>
          <div v-if="toast.description" class="md3-toast__description">
            {{ toast.description }}
          </div>
        </div>
        <div class="md3-toast__actions">
          <button
            v-if="toast.action"
            type="button"
            data-testid="md3-toast-action"
            class="md3-toast__action"
            @click="triggerAction(toast)"
          >
            {{ toast.action.label }}
          </button>
          <button
            type="button"
            data-testid="md3-toast-close"
            class="md3-toast__close"
            :aria-label="t('common.close')"
            @click="remove(toast.id)"
          >
            <UIcon name="i-lucide-x" class="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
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
