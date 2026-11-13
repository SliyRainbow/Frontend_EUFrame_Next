<script setup lang="ts">
import { useI18n } from '#imports'
import UIcon from '../UIcon.vue'
import StatePanel from './StatePanel.vue'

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
  <StatePanel
    data-testid="load-error-state"
    role="alert"
    :aria-busy="pending || undefined"
    :compact="compact"
    :title="compact ? undefined : (title ?? t('common.loadErrorTitle'))"
    :message="message === '' ? undefined : (message ?? t('common.loadErrorHint'))"
    :icon="icon"
    :class="{ 'min-h-80': !compact }"
  >
    <template v-if="retryable || $slots.actions" #actions>
      <md-text-button v-if="retryable && compact" :data-testid="retryTestId" :disabled="pending || undefined" @click="retry">
        {{ retryLabel ?? t('common.retry') }}
      </md-text-button>
      <md-filled-button v-else-if="retryable" :data-testid="retryTestId" :disabled="pending || undefined" @click="retry">
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
        <UIcon slot="icon" name="i-mdi-refresh" aria-hidden="true" />
        {{ retryLabel ?? t('common.retry') }}
      </md-filled-button>
      <slot name="actions" />
    </template>
  </StatePanel>
</template>
