<script setup lang="ts">
import { useI18n } from '#imports'
import ModalDialog from './ModalDialog.vue'

const props = withDefaults(defineProps<{
  open: boolean
  message: string
  title?: string
  submitting?: boolean
  tone?: 'danger' | 'primary'
  confirmDisabled?: boolean
  confirmLabel?: string
  cancelLabel?: string
  testId?: string
  confirmTestId?: string
}>(), { title: undefined, submitting: false, tone: 'danger', confirmDisabled: false,
  confirmLabel: undefined, cancelLabel: undefined, testId: 'confirm-dialog', confirmTestId: 'confirm-submit' })
const emit = defineEmits<{ confirm: [], close: [] }>()
const { t } = useI18n()

function confirm() {
  if (!props.submitting && !props.confirmDisabled) emit('confirm')
}
</script>

<template>
  <ModalDialog :open="open" :title="title ?? t('common.confirmTitle')" :icon="tone === 'danger' ? 'i-lucide-triangle-alert' : 'i-lucide-circle-help'" max-width="24rem" :data-testid="testId" @close="emit('close')">
    <p class="text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">
      {{ message }}
    </p>
    <div v-if="$slots.default" class="mt-3">
      <slot />
    </div>
    <template #actions>
      <md-text-button type="button" @click="emit('close')">
        {{ cancelLabel ?? t('common.cancel') }}
      </md-text-button>
      <md-filled-button type="button" :class="{ 'ui-danger-action': tone === 'danger' }" :data-testid="confirmTestId" :disabled="submitting || confirmDisabled || undefined" @click="confirm">
        {{ confirmLabel ?? t('common.confirm') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
