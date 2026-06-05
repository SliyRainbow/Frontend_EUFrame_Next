<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'

const props = defineProps<{ message?: string }>()
const { t } = useI18n()

const text = computed(() => props.message ?? t('pages.common.empty'))
</script>

<template>
  <div data-testid="empty-state" class="flex flex-col items-center gap-3 py-16 text-slate-400">
    <UIcon data-testid="empty-state-icon" name="i-lucide-package-open" class="size-10" />
    <p data-testid="empty-state-message" class="text-sm">{{ text }}</p>
  </div>
</template>
