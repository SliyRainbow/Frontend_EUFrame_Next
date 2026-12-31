<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import type { OnlinePaymentChannel } from '../../features/commerce/api/paymentChannels'
import { isRechargeAmount } from '../../features/commerce/model/rechargeSettings'
import { formatMoneyAmount } from '../../utils/amount'
import ModalDialog from '../ui/ModalDialog.vue'
import PaymentChannelPicker from './PaymentChannelPicker.vue'

const props = defineProps<{ open: boolean, busy: boolean }>()
const emit = defineEmits<{ close: [], confirm: [amount: string, channel: OnlinePaymentChannel] }>()
const { t } = useI18n()
const { settings, ensureLoaded } = useSiteSettings()
const recharge = computed(() => settings.value.recharge)
const amount = ref('')
const channel = ref<OnlinePaymentChannel | null>(null)
const valid = computed(() => isRechargeAmount(amount.value))
const formatted = computed(() => valid.value ? formatMoneyAmount(amount.value) : '')

watch(() => props.open, (open) => {
  if (open) {
    amount.value = ''
    channel.value = null
    void ensureLoaded()
  }
}, { immediate: true })

function submit() {
  if (valid.value && channel.value && !props.busy) emit('confirm', amount.value, channel.value)
}
</script>

<template>
  <ModalDialog
    :open="open" :title="t('account.wallet.recharge.title')" icon="i-lucide-wallet"
    :closable="!busy" :close-label="t('common.cancel')" max-width="31rem"
    data-testid="account-wallet-recharge-dialog" @close="!busy && emit('close')"
  >
    <div class="space-y-5">
      <fieldset v-if="recharge.presetAmounts.length" :disabled="busy" class="min-w-0">
        <legend class="mb-2 text-sm font-medium">
          {{ t('account.wallet.recharge.presets') }}
        </legend>
        <div class="preset-grid">
          <button
            v-for="preset in recharge.presetAmounts" :key="preset" type="button"
            class="preset" :aria-pressed="formatted === formatMoneyAmount(preset)" @click="amount = preset"
          >
            <span class="text-xs">¥</span>{{ preset }}
          </button>
        </div>
      </fieldset>
      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" for="wallet-recharge-amount">{{ t('account.wallet.recharge.amount') }}</label>
        <div class="ui-dialog-field ui-dialog-field--with-icon">
          <span class="ui-dialog-field__icon text-base font-semibold">¥</span>
          <input
            id="wallet-recharge-amount"
            data-testid="account-wallet-recharge-amount"
            type="text"
            inputmode="decimal"
            :disabled="busy"
            :placeholder="t('account.wallet.recharge.amount')"
            :value="amount"
            class="ui-dialog-field__input tabular-nums"
            @input="amount = ($event.target as HTMLInputElement).value.trim()"
          >
        </div>
        <p class="ui-dialog-field__hint m-0">
          {{ t('account.wallet.recharge.amountHint') }}
        </p>
      </div>
      <PaymentChannelPicker v-if="open" v-model="channel" :disabled="busy" />
      <aside v-if="recharge.notice" :aria-label="t('account.wallet.recharge.notice')" class="recharge-notice">
        <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
        <div class="min-w-0">
          <h3 class="text-sm font-semibold">
            {{ t('account.wallet.recharge.notice') }}
          </h3>
          <p class="mt-1 whitespace-pre-wrap break-words text-sm">
            {{ recharge.notice }}
          </p>
        </div>
      </aside>
    </div>
    <template #actions>
      <button
        type="button"
        class="ui-dialog-btn ui-dialog-btn--primary w-full"
        data-testid="account-wallet-recharge-confirm"
        :disabled="!valid || !channel || busy"
        @click="submit"
      >
        {{ formatted ? t('account.wallet.recharge.payAmount', { amount: formatted }) : t('account.wallet.recharge.confirm') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}
@media (max-width: 23rem) {
  .preset-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.preset {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.2rem;
  padding: 0.75rem 0.25rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface);
  font-size: 1.125rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
@media (hover: hover) {
  .preset:hover { border-color: var(--md-sys-color-primary); }
}
.preset:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.preset[aria-pressed="true"] {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.recharge-notice {
  display: flex;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  overflow-wrap: anywhere;
}
</style>
