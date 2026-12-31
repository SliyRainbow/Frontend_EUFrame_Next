<script setup lang="ts">
/**
 * 结算弹窗里的收货地址：平时只显示选中的那一个，点「更换」才展开地址簿。
 *
 * <p>收起是常态——绝大多数买家就用默认地址，把整本地址簿摊开（原先的结算页就是这样）
 * 只会把商品和金额挤到下面去。地址的增删改仍在地址簿页做，这里只选。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { formatAddressLine, MAX_ADDRESSES_PER_USER, type ShippingAddress } from '../../../features/commerce/model/shippingAddress'
import { maskPhone } from '../../../features/commerce/presentation/shippingAddress'

const props = defineProps<{
  addresses: ShippingAddress[]
  selectedId: string | null
  loaded: boolean
}>()

const emit = defineEmits<{
  select: [addressId: string]
  add: []
}>()

const { t } = useI18n()

const expanded = ref(false)
const selected = computed(() => props.addresses.find(address => address.id === props.selectedId) ?? null)
const atLimit = computed(() => props.addresses.length >= MAX_ADDRESSES_PER_USER)

// 地址簿重新取回（例如弹窗再次打开）时回到收起状态
watch(() => props.addresses, () => { expanded.value = false })

function choose(addressId: string) {
  emit('select', addressId)
  expanded.value = false
}
</script>

<template>
  <section
    data-testid="checkout-address"
    class="overflow-hidden rounded-[var(--md-sys-shape-large)]"
  >
    <header class="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2">
      <span class="inline-flex items-center gap-2 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        <UIcon name="i-lucide-map-pin" class="size-4 text-[var(--md-sys-color-primary)]" />
        {{ t('pages.checkout.address.title') }}
      </span>
      <div v-if="loaded && addresses.length > 0" class="flex items-center gap-1">
        <md-text-button
          data-testid="checkout-address-add"
          :disabled="atLimit || undefined"
          @click="emit('add')"
        >
          {{ t('pages.checkout.address.add') }}
        </md-text-button>
        <md-text-button
          v-if="addresses.length > 1"
          data-testid="checkout-address-toggle"
          @click="expanded = !expanded"
        >
          {{ expanded ? t('pages.checkout.address.collapse') : t('pages.checkout.address.change') }}
        </md-text-button>
      </div>
    </header>

    <div v-if="!loaded" class="space-y-2 px-4 py-3" aria-hidden="true">
      <div class="ef-shimmer h-4 w-40 rounded-full" />
      <div class="ef-shimmer h-3 w-64 rounded-full" />
    </div>

    <div v-else-if="addresses.length === 0" data-testid="checkout-address-empty" class="space-y-2.5 px-4 py-3 text-sm">
      <p class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.checkout.address.empty') }}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <md-filled-tonal-button data-testid="checkout-address-add" @click="emit('add')">
          {{ t('pages.checkout.address.add') }}
        </md-filled-tonal-button>
        <NuxtLink to="/account/addresses" data-testid="checkout-address-manage" class="text-xs text-[var(--md-sys-color-primary)] hover:underline">
          {{ t('pages.checkout.address.manage') }}
        </NuxtLink>
      </div>
    </div>

    <!-- 没有选中项时（理论上不会：总会预选默认地址）也摊开地址簿，别让这一块变成空白 -->
    <div v-else-if="expanded || !selected" data-testid="checkout-address-list" class="space-y-1 px-2 py-2" role="radiogroup" :aria-label="t('pages.checkout.address.title')">
      <label
        v-for="address in addresses"
        :key="address.id"
        :data-testid="`checkout-address-${address.id}`"
        class="flex cursor-pointer items-start gap-3 rounded-[var(--md-sys-shape-medium)] px-2 py-2 text-sm transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
      >
        <md-radio
          name="checkout-address"
          :checked="address.id === selectedId || undefined"
          @change="choose(address.id)"
        />
        <span class="min-w-0">
          <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ address.receiverName }} {{ maskPhone(address.receiverPhone) }}</span>
          <span
            v-if="address.defaultAddress"
            class="ml-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-1.5 py-0.5 text-[11px] text-[var(--md-sys-color-on-secondary-container)]"
          >{{ t('pages.checkout.address.defaultTag') }}</span>
          <span class="block break-words text-[var(--md-sys-color-on-surface-variant)]">{{ formatAddressLine(address) }}</span>
        </span>
      </label>
      <div class="flex flex-wrap items-center justify-between gap-2 px-2 pt-1">
        <md-text-button
          data-testid="checkout-address-list-add"
          :disabled="atLimit || undefined"
          @click="emit('add')"
        >
          {{ t('pages.checkout.address.add') }}
        </md-text-button>
        <NuxtLink to="/account/addresses" data-testid="checkout-address-manage" class="text-xs text-[var(--md-sys-color-primary)] hover:underline">
          {{ t('pages.checkout.address.manage') }}
        </NuxtLink>
      </div>
    </div>

    <div v-else data-testid="checkout-address-selected" class="px-4 py-3 text-sm">
      <p class="font-medium text-[var(--md-sys-color-on-surface)]">
        {{ selected.receiverName }} {{ maskPhone(selected.receiverPhone) }}
      </p>
      <p class="mt-0.5 break-words text-[var(--md-sys-color-on-surface-variant)]">
        {{ formatAddressLine(selected) }}
      </p>
      <NuxtLink
        v-if="atLimit"
        to="/account/addresses"
        data-testid="checkout-address-manage"
        class="mt-2 inline-block text-xs text-[var(--md-sys-color-primary)] hover:underline"
      >
        {{ t('pages.checkout.address.manage') }}
      </NuxtLink>
    </div>
  </section>
</template>
