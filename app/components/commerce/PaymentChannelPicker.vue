<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchPaymentChannels, type OnlinePaymentChannel } from '../../features/commerce/api/payment-channels'
import LoadErrorState from '../ui/LoadErrorState.vue'

const props = withDefaults(defineProps<{ modelValue: OnlinePaymentChannel | null; disabled?: boolean; deferred?: boolean }>(), { disabled: false, deferred: false })
const emit = defineEmits<{ 'update:modelValue': [value: OnlinePaymentChannel | null]; availability: [available: boolean] }>()
const { t } = useI18n()
const config = useRuntimeConfig()
const channels = ref<OnlinePaymentChannel[]>([])
const loading = ref(false)
const failed = ref(false)
let request: AbortController | null = null

function selectChannel(preferred: OnlinePaymentChannel | null) {
  const selected = preferred && channels.value.includes(preferred) ? preferred : channels.value[0] ?? null
  emit('update:modelValue', props.deferred ? null : selected)
}

watch(() => props.deferred, () => selectChannel(props.modelValue))

async function load() {
  request?.abort()
  const controller = new AbortController()
  request = controller
  loading.value = true
  failed.value = false
  const preferred = props.modelValue
  channels.value = []
  emit('update:modelValue', null)
  emit('availability', false)
  try {
    const available = await fetchPaymentChannels({ apiBase: config.public.apiBase as string | undefined, signal: controller.signal })
    if (controller.signal.aborted) return
    channels.value = available
    selectChannel(preferred)
    emit('availability', available.length > 0)
  } catch {
    if (!controller.signal.aborted) { channels.value = []; failed.value = true }
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}
void load()
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <fieldset data-testid="payment-channel-picker" :disabled="disabled || loading" class="space-y-2">
    <legend class="mb-2 text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.paymentChannel.label') }}</legend>
    <p v-if="loading" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.paymentChannel.loading') }}</p>
    <LoadErrorState v-else-if="failed" compact @retry="load" />
    <p v-else-if="channels.length === 0" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.paymentChannel.unavailable') }}</p>
    <p v-else-if="deferred" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.paymentChannel.choosePerOrder') }}</p>
    <div v-else class="flex flex-wrap gap-2">
      <label v-for="channel in channels" :key="channel" class="flex cursor-pointer items-center gap-2 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-sm">
        <input
          type="radio" name="online-payment-channel" :value="channel" :checked="modelValue === channel"
          :data-testid="`payment-channel-${channel.toLowerCase()}`" @change="emit('update:modelValue', channel)">
        {{ t(`pages.paymentChannel.${channel.toLowerCase()}`) }}
      </label>
    </div>
  </fieldset>
</template>
