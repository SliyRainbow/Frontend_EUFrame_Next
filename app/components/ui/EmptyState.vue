<script setup lang="ts">
import { useI18n } from '#imports'
import StatePanel from './StatePanel.vue'
import UIcon from './UIcon.vue'

withDefaults(defineProps<{ message?: string, title?: string, icon?: string, compact?: boolean, plain?: boolean }>(), {
  message: undefined, title: undefined, icon: 'i-lucide-package-open', compact: false, plain: false
})
const { t } = useI18n()
</script>

<template>
  <StatePanel data-testid="empty-state" class="ui-empty-state" :class="{ 'ui-empty-state--plain': plain }" :title="title" :compact="compact">
    <template #icon>
      <UIcon data-testid="empty-state-icon" :name="icon" :class="compact ? 'size-5' : 'size-8'" />
    </template>
    <p data-testid="empty-state-message" class="text-sm leading-6" :class="{ 'font-medium text-[var(--md-sys-color-on-surface)]': !title }">
      <slot>{{ message ?? t('pages.common.empty') }}</slot>
    </p>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </StatePanel>
</template>
