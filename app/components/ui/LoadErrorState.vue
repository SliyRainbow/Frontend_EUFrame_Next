<script setup lang="ts">
import { useI18n } from '#imports'
import UIcon from '../UIcon.vue'

const props = withDefaults(defineProps<{
  title?: string
  message?: string
  icon?: string
  compact?: boolean
  pending?: boolean
  retryable?: boolean
  retryLabel?: string
  retryTestId?: string
}>(), {
  title: undefined,
  message: undefined,
  retryLabel: undefined,
  retryTestId: undefined,
  icon: 'i-mdi-cloud-off-outline',
  compact: false,
  pending: false,
  retryable: true
})
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()

function retry() {
  if (!props.pending) emit('retry')
}
</script>

<template>
  <div
    data-testid="load-error-state"
    role="alert"
    :aria-busy="pending || undefined"
    class="flex w-full items-center justify-center text-center text-[var(--md-sys-color-on-surface-variant)]"
    :class="compact ? 'flex-wrap gap-3 py-4 text-sm' : 'min-h-80 flex-col gap-5 px-5 py-10'"
  >
    <div v-if="!compact" class="flex size-16 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)]" aria-hidden="true">
      <UIcon :name="icon" class="size-8" />
    </div>
    <UIcon v-else :name="icon" class="size-5 shrink-0" aria-hidden="true" />
    <div :class="compact ? 'min-w-0' : 'max-w-sm space-y-2'">
      <h2 v-if="!compact" class="text-lg font-semibold text-[var(--md-sys-color-on-surface)]">{{ title ?? t('common.loadErrorTitle') }}</h2>
      <p v-if="message !== ''" class="text-sm leading-6">{{ message ?? t('common.loadErrorHint') }}</p>
    </div>
    <div v-if="retryable || $slots.actions" class="flex shrink-0 flex-wrap items-center justify-center gap-2">
      <md-text-button v-if="retryable && compact" :data-testid="retryTestId" :disabled="pending || undefined" @click="retry">
        {{ retryLabel ?? t('common.retry') }}
      </md-text-button>
      <md-filled-button v-else-if="retryable" :data-testid="retryTestId" :disabled="pending || undefined" @click="retry">
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
        <UIcon slot="icon" name="i-mdi-refresh" aria-hidden="true" />
        {{ retryLabel ?? t('common.retry') }}
      </md-filled-button>
      <slot name="actions" />
    </div>
  </div>
</template>
