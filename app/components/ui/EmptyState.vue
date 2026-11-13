<script setup lang="ts">
import { useI18n } from '#imports'
import StatePanel from './StatePanel.vue'
import UIcon from '../UIcon.vue'

withDefaults(defineProps<{ message?: string; title?: string; icon?: string; compact?: boolean }>(), {
  message: undefined, title: undefined, icon: 'i-lucide-package-open', compact: false
})
const { t } = useI18n()
</script>

<template>
  <StatePanel data-testid="empty-state" :title="title" :compact="compact">
    <template #icon><UIcon data-testid="empty-state-icon" :name="icon" :class="compact ? 'size-5' : 'size-8'" /></template>
    <p data-testid="empty-state-message" class="text-sm leading-6">{{ message ?? t('pages.common.empty') }}</p>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </StatePanel>
</template>
