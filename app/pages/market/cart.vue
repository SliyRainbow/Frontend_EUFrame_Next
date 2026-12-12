<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 购物车页面：按所属商户分组展示商品条目。
 *
 * 勾选状态由前端 `useCart` 维护，触发结算时在当前页唤起 `CheckoutDialog` 并传入当前已选条目的快照；
 * 已下架、删除或规格停用的失效条目禁用勾选并展示不可购买原因。
 */
import { onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import CheckoutDialog from '../../components/commerce/checkout/CheckoutDialog.vue'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import QuantityStepper from '../../components/commerce/QuantityStepper.vue'
import type { CheckoutSource } from '../../composables/commerce/useCheckout'
import { useCart } from '../../composables/commerce/useCart'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../utils/safeUrl'
import { cartLineAmount, cartLinePoints, type CartItem } from '../../features/commerce/model/cart'
import { MAX_PURCHASE_QUANTITY } from '../../features/commerce/model/storefront'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const cart = useCart()
const { sessionKey, isAuthenticated } = useAuthSession()
useSeo({ title: () => t('pages.cart.title'), robots: 'noindex,nofollow' })

/** 单价/小计的展示：现金与积分是「二选一」，与商品卡同一套口径。 */
function priceLabel(amount: string | null, points: number | null): string {
  const parts: string[] = []
  if (amount !== null) parts.push(t('pages.market.card.money', { amount }))
  if (points !== null) parts.push(t('pages.market.card.points', { points }))
  return parts.join(t('pages.market.card.priceSeparator'))
}

function unitPriceLabel(item: CartItem): string {
  return priceLabel(item.priceAmount, item.pricePoints)
}

function subtotalLabel(item: CartItem): string {
  return priceLabel(cartLineAmount(item), cartLinePoints(item))
}

function quantityLimit(item: CartItem): number {
  return item.maxQuantity ?? (item.available ? MAX_PURCHASE_QUANTITY : 0)
}

/** 确认订单弹窗的来源；null 即关闭。交的是当前勾选的快照，弹窗打开后再勾选不影响这一单。 */
const checkoutSource = ref<CheckoutSource | null>(null)

function goCheckout() {
  if (cart.canCheckout.value) checkoutSource.value = { kind: 'cart', items: [...cart.selectedItems.value] }
}

onMounted(() => { void cart.refresh() })
watch(sessionKey, () => {
  checkoutSource.value = null
  if (isAuthenticated.value) void cart.refresh()
})
</script>

<template>
  <div data-testid="cart-page" class="mx-auto w-full max-w-[80rem]">
    <PageHeader
      icon="i-lucide-shopping-cart"
      :title="t('pages.cart.title')"
      :description="t('pages.cart.description')"
    />

    <!-- 仅在首次加载尚未完成且未发生错误时展示骨架屏；请求失败时切换为可重试错误态 -->
    <div v-if="!cart.loaded.value && !cart.failed.value" data-testid="cart-skeleton" class="mt-4 space-y-3" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <LoadErrorState v-else-if="cart.failed.value" data-testid="cart-load-failed" :message="t('pages.cart.loadFailed')" :pending="cart.pending.value" retry-test-id="cart-retry" @retry="cart.refresh" />

    <EmptyState v-else-if="cart.isEmpty.value" plain :message="t('pages.cart.empty')" />

    <template v-else>
      <section
        v-for="group in cart.groups.value"
        :key="group.merchantId || 'unavailable'"
        :data-testid="`cart-group-${group.merchantId || 'unavailable'}`"
        class="mt-4 overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface)]"
      >
        <header class="flex items-center gap-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2.5">
          <!-- 无关联商户的失效商品分组使用通用店铺图标占位 -->
          <UIcon v-if="group.merchantId === ''" name="i-lucide-store" class="size-4 text-[var(--md-sys-color-on-surface-variant)]" />
          <MerchantAvatar v-else :src="group.merchantAvatarUrl" :name="group.merchantName" size="sm" />
          <span class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ group.merchantId === '' ? t('pages.cart.unavailableGroup') : (group.merchantName ?? t('pages.cart.unknownSeller')) }}
          </span>
        </header>

        <div
          v-for="item in group.items"
          :key="item.itemId"
          :data-testid="`cart-item-${item.itemId}`"
          :class="[
            'flex items-center gap-3 px-4 py-3',
            'border-b border-[var(--md-sys-color-outline-variant)] last:border-b-0',
            item.available ? '' : 'opacity-60'
          ]"
        >
          <md-checkbox
            :data-testid="`cart-select-${item.itemId}`"
            :checked="cart.isSelected(item)"
            :disabled="!item.available || undefined"
            :aria-label="t('pages.cart.selectItem')"
            @change="cart.toggle(item)"
          />

          <div class="size-16 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)]">
            <img
              v-if="safeImageUrl(item.coverUrl)"
              loading="lazy"
              decoding="async"
              :src="safeImageUrl(item.coverUrl)!"
              :alt="item.productTitle ?? ''"
              class="size-full object-cover"
            >
            <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-package" class="size-6" />
            </div>
          </div>

          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">
              {{ item.productTitle ?? t('pages.cart.unavailableGroup') }}
            </p>
            <p v-if="item.skuName" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ item.skuName }}
            </p>
            <p
              v-if="!item.available"
              :data-testid="`cart-unavailable-reason-${item.itemId}`"
              class="mt-0.5 text-xs text-[var(--md-sys-color-error)]"
            >
              {{ item.unavailableReason }}
            </p>
          </div>

          <span class="w-28 shrink-0 text-right text-sm text-[var(--md-sys-color-on-surface)]">
            {{ item.available ? unitPriceLabel(item) : '—' }}
          </span>

          <QuantityStepper
            :model-value="item.quantity"
            :max="quantityLimit(item)"
            :disabled="quantityLimit(item) === 0 || cart.busyIds.value.has(item.itemId)"
            :test-id="`cart-quantity-${item.itemId}`"
            @update:model-value="cart.changeQuantity(item, $event)"
          />

          <span
            :data-testid="`cart-subtotal-${item.itemId}`"
            class="w-28 shrink-0 text-right text-sm font-medium text-[var(--md-sys-color-primary)]"
          >
            {{ item.available ? subtotalLabel(item) : '—' }}
          </span>

          <md-icon-button
            :data-testid="`cart-remove-${item.itemId}`"
            :disabled="cart.busyIds.value.has(item.itemId) || undefined"
            :aria-label="t('pages.cart.remove')"
            @click="cart.remove([item.itemId])"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </md-icon-button>
        </div>
      </section>

      <!-- 结算栏：吸底，滚动长购物车时始终可及 -->
      <div
        data-testid="cart-footer"
        class="sticky bottom-4 mt-4 flex flex-wrap items-center gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 shadow-sm"
      >
        <label class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox
            data-testid="cart-select-all"
            :checked="cart.allSelected.value"
            @change="cart.toggleAll()"
          />
          {{ t('pages.cart.selectAll') }}
        </label>
        <span data-testid="cart-selected-count" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.cart.selectedCount', { count: cart.selectedCount.value }) }}
        </span>
        <span class="ml-auto text-right">
          <span data-testid="cart-total" class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.cart.total') }}
            <span class="text-base font-bold text-[var(--md-sys-color-primary)]">
              {{ priceLabel(cart.totalAmount.value, cart.totalPoints.value > 0 ? cart.totalPoints.value : null) || '—' }}
            </span>
          </span>
          <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.cart.totalHint') }}</span>
        </span>
        <md-filled-button
          data-testid="cart-checkout"
          :disabled="!cart.canCheckout.value || undefined"
          @click="goCheckout"
        >
          {{ t('pages.cart.checkout') }}
        </md-filled-button>
      </div>
    </template>

    <CheckoutDialog :source="checkoutSource" @close="checkoutSource = null" />
  </div>
</template>
