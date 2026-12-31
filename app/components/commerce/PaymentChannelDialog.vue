<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import PaymentChannelPicker from './PaymentChannelPicker.vue'
import type { OnlinePaymentChannel } from '../../features/commerce/api/paymentChannels'

const props = defineProps<{ open: boolean, busy: boolean }>()
const emit = defineEmits<{ close: [], confirm: [channel: OnlinePaymentChannel] }>()
const { t } = useI18n()
const channel = ref<OnlinePaymentChannel | null>(null)
watch(() => props.open, () => { channel.value = null })
</script>

<template>
  <ModalDialog :open="open" icon="i-lucide-credit-card" :title="t('pages.paymentChannel.label')" data-testid="payment-channel-dialog" @close="emit('close')">
    <PaymentChannelPicker v-if="open" v-model="channel" :disabled="busy" />
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" :disabled="busy" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="payment-channel-confirm"
        :disabled="!channel || busy"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="channel && emit('confirm', channel)"
      >
        {{ t('pages.paymentChannel.continue') }}
      </button>
    </template>
  </ModalDialog>
</template>
