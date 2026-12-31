<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchPaymentChannels, type OnlinePaymentChannel } from '../../features/commerce/api/paymentChannels'
import LoadErrorState from '../ui/LoadErrorState.vue'

const props = withDefaults(defineProps<{ modelValue: OnlinePaymentChannel | null, disabled?: boolean, deferred?: boolean }>(), { disabled: false, deferred: false })
const emit = defineEmits<{ 'update:modelValue': [value: OnlinePaymentChannel | null], 'availability': [available: boolean] }>()
const { t } = useI18n()
const config = useRuntimeConfig()
const groupName = useId()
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
  <fieldset data-testid="payment-channel-picker" :disabled="disabled || loading" class="min-w-0 space-y-2">
    <legend class="mb-2 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
      {{ t('pages.paymentChannel.label') }}
    </legend>
    <p v-if="loading" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('pages.paymentChannel.loading') }}
    </p>
    <LoadErrorState v-else-if="failed" compact :pending="loading" @retry="load" />
    <p v-else-if="channels.length === 0" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('pages.paymentChannel.unavailable') }}
    </p>
    <p v-else-if="deferred" role="status" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('pages.paymentChannel.choosePerOrder') }}
    </p>
    <div v-else class="channel-options">
      <label v-for="channel in channels" :key="channel" class="channel-card">
        <input
          type="radio" :name="groupName" :value="channel" :checked="modelValue === channel"
          :data-testid="`payment-channel-${channel.toLowerCase()}`" @change="emit('update:modelValue', channel)"
        >
        <span class="channel-brand" :class="channel === 'ALIPAY' ? 'alipay' : 'wechat'" aria-hidden="true" />
        <span class="whitespace-nowrap text-sm font-semibold">{{ t(`pages.paymentChannel.${channel.toLowerCase()}`) }}</span>
        <span class="channel-indicator" aria-hidden="true">
          <UIcon v-if="modelValue === channel" name="i-lucide-check" class="size-3" />
        </span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.channel-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.channel-card {
  position: relative;
  display: flex;
  flex: 1 1 8.5rem;
  align-items: center;
  gap: 0.375rem;
  min-height: 3.25rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface);
}
.channel-card:has(:checked) {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.channel-card:has(:focus-visible) {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.channel-card input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.channel-card:has(:disabled) { opacity: 0.6; }
.channel-card input:disabled { cursor: default; }
.channel-brand {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  mask: var(--brand-icon) center / contain no-repeat;
  background: var(--brand-color);
}
.alipay { --brand-color: #1677ff; --brand-icon: url('../../assets/icons/alipay.svg'); }
.wechat { --brand-color: #07a34a; --brand-icon: url('../../assets/icons/wechat.svg'); }
.channel-indicator {
  display: grid;
  flex: none;
  place-items: center;
  width: 1rem;
  height: 1rem;
  margin-inline-start: auto;
  border: 1px solid var(--md-sys-color-outline);
  border-radius: 50%;
}
.channel-card:has(:checked) .channel-indicator {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}
</style>
