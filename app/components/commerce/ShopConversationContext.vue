<script setup lang="ts">
import { useI18n } from '#imports'
import { computed, ref, watch } from 'vue'
import type { ShopContact } from '../../features/commerce/model/shop'
import { safeImageUrl } from '../../utils/safeUrl'

const props = defineProps<{ contact: ShopContact }>()
defineEmits<{ insertProduct: [], insertOrder: [] }>()
const { t } = useI18n()
const coverFailed = ref(false)
const cover = computed(() => coverFailed.value ? '' : safeImageUrl(props.contact.product?.coverUrl))
watch(() => props.contact.product?.coverUrl, () => { coverFailed.value = false })

const orderCoverFailed = ref(false)
const orderCover = computed(() => orderCoverFailed.value ? '' : safeImageUrl(props.contact.order?.coverUrl))
watch(() => props.contact.order?.coverUrl, () => { orderCoverFailed.value = false })
const orderStatusLabel = computed(() => (props.contact.order ? t(`pages.orders.status.${props.contact.order.status.toLowerCase()}`) : ''))
</script>

<template>
  <div data-testid="shop-conversation-context" class="shrink-0 space-y-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <NuxtLink :to="`/market/shops/${props.contact.shop.id}`" class="font-medium text-[var(--md-sys-color-primary)]">{{ t('pages.market.shop.serviceTitle', { name: contact.shop.displayName }) }}</NuxtLink>
      <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.shop.receivedBy', { name: contact.displayName }) }}</span>
    </div>
    <div v-if="contact.product" class="flex min-w-0 flex-wrap items-center gap-3">
      <NuxtLink :to="`/market/${contact.product.id}`" class="flex min-w-0 flex-1 items-center gap-2">
        <img v-if="cover" :src="cover" alt="" class="size-10 shrink-0 rounded-[var(--md-sys-shape-small)] object-cover" @error="coverFailed = true">
        <span v-else class="grid size-10 shrink-0 place-items-center rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]"><UIcon name="i-lucide-package" class="size-5" aria-hidden="true" /></span>
        <span class="min-w-0 break-words text-sm text-[var(--md-sys-color-on-surface)]">{{ contact.product.title }}</span>
      </NuxtLink>
      <md-text-button data-testid="shop-insert-product" @click="$emit('insertProduct')">
        {{ t('pages.market.shop.insertProduct') }}
      </md-text-button>
    </div>
    <div v-if="contact.order" data-testid="shop-order-context" class="flex min-w-0 flex-wrap items-center gap-3">
      <NuxtLink :to="`/account/orders/${contact.order.id}`" data-testid="shop-order-link" class="flex min-w-0 flex-1 items-center gap-2">
        <img v-if="orderCover" :src="orderCover" alt="" class="size-10 shrink-0 rounded-[var(--md-sys-shape-small)] object-cover" @error="orderCoverFailed = true">
        <span v-else class="grid size-10 shrink-0 place-items-center rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]"><UIcon name="i-lucide-receipt-text" class="size-5" aria-hidden="true" /></span>
        <div class="min-w-0 flex-1">
          <p v-if="contact.order.summaryTitle?.trim()" class="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ contact.order.summaryTitle.trim() }}
          </p>
          <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span data-testid="shop-order-no" class="font-mono">{{ t('shopContact.orderNumber', { orderNo: contact.order.orderNo }) }}</span>
            <span aria-hidden="true">·</span>
            <span data-testid="shop-order-status" class="font-medium text-[var(--md-sys-color-primary)]">{{ orderStatusLabel }}</span>
          </div>
        </div>
      </NuxtLink>
      <md-text-button data-testid="shop-insert-order" @click="$emit('insertOrder')">
        {{ t('shopContact.insertOrder') }}
      </md-text-button>
    </div>
  </div>
</template>
