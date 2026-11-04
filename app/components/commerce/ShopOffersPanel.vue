<script setup lang="ts">
/**
 * 商品页的店铺优惠：运费（按这件商品能用的付法写）与此刻在进行的满减。
 *
 * <p>只是展示——一张单实际收多少由结算报价算。挂载之后才取、不进首屏；取不到就不显示这一块，
 * 不影响商品页主体，也不弹提示（这不是买家要处理的错误）。满减只减现金：只收积分的商品不提它。</p>
 */
import { onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { ApiError } from '../../services/http'
import { fetchShopOffers } from '../../features/commerce/api/storefront'
import type { ShopOffers } from '../../features/commerce/model/promotion'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import { shippingOfferLabel, spendDiscountTiersLabel } from '../../features/commerce/presentation/promotion'

const props = defineProps<{
  merchantId: string
  /** 这件商品收不收现金、收不收积分（任一在售规格有那种价即可）。 */
  accepts: { cash: boolean; points: boolean }
}>()

const { t, locale } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const offers = ref<ShopOffers | null>(null)

async function load(merchantId: string) {
  try {
    const loaded = await fetchShopOffers(merchantId, { apiBase })
    if (merchantId === props.merchantId) offers.value = loaded
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    offers.value = null
  }
}

onMounted(() => { void load(props.merchantId) })
watch(() => props.merchantId, (merchantId) => {
  offers.value = null
  void load(merchantId)
})
</script>

<template>
  <dl v-if="offers" data-testid="shop-offers" class="space-y-1.5 text-sm" :aria-label="t('pages.market.offers.title')">
    <div class="flex gap-3">
      <dt class="w-12 shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.offers.shipping') }}</dt>
      <dd data-testid="shop-offers-shipping" class="text-[var(--md-sys-color-on-surface)]">
        {{ shippingOfferLabel(offers.shipping, accepts, t) }}
      </dd>
    </div>
    <div v-if="offers.spendDiscount && accepts.cash" class="flex gap-3">
      <dt class="w-12 shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.offers.spendDiscount') }}</dt>
      <dd data-testid="shop-offers-spend-discount" class="text-[var(--md-sys-color-error)]">
        {{ spendDiscountTiersLabel(offers.spendDiscount, t) }}
        <span v-if="accepts.points" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.offers.cashOnly') }}
        </span>
        <span v-if="offers.spendDiscount.endsAt" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          · {{ t('pages.market.offers.until', { time: formatOrderTime(offers.spendDiscount.endsAt, locale) }) }}
        </span>
      </dd>
    </div>
  </dl>
</template>
