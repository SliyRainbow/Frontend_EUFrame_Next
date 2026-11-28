<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import PaymentChannelPicker from './PaymentChannelPicker.vue'
import type { OnlinePaymentChannel } from '../../features/commerce/api/payment-channels'

const props = defineProps<{ open: boolean; busy: boolean }>()
const emit = defineEmits<{ close: []; confirm: [channel: OnlinePaymentChannel] }>()
const { t } = useI18n()
const channel = ref<OnlinePaymentChannel | null>(null)
watch(() => props.open, () => { channel.value = null })
</script>

<template>
  <ModalDialog :open="open" :title="t('pages.paymentChannel.label')" data-testid="payment-channel-dialog" @close="emit('close')">
    <PaymentChannelPicker v-if="open" v-model="channel" :disabled="busy" />
    <template #actions>
      <md-text-button :disabled="busy || undefined" @click="emit('close')">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="payment-channel-confirm" :disabled="!channel || busy || undefined"
        @click="channel && emit('confirm', channel)">{{ t('pages.paymentChannel.continue') }}</md-filled-button>
    </template>
  </ModalDialog>
</template>
