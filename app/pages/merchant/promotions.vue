<script setup lang="ts">
/**
 * 商户平台 · 促销：店铺满减。商品折扣跟着商品走，在「商品」页按商品设置。
 *
 * <p>两种促销都由店铺承担，买家在商品页、购物车与结算时看到的就是下单时收的（都在后端按同一段定价算）。
 * 店铺暂停或关闭期间能看不能改。</p>
 */
import { onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import MerchantSpendDiscountForm from '../../components/merchant/MerchantSpendDiscountForm.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useSeo } from '../../composables/ui/useSeo'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const merchant = useMerchantWorkspace()

onMounted(() => { void merchant.ensureLoaded() })

useSeo({ title: () => t('merchant.promotions.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-promotions-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.promotions.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.description') }}
      </p>
    </header>

    <MerchantSuspendedNotice />

    <MerchantSpendDiscountForm :readonly="merchant.suspended.value" />

    <section
      data-testid="merchant-promotions-product-discount"
      class="space-y-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
    >
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.promotions.productDiscount.title') }}</h2>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.productDiscount.whereToSet') }}
      </p>
      <NuxtLink
        to="/merchant/products"
        data-testid="merchant-promotions-to-products"
        class="inline-flex items-center gap-1 text-sm font-medium text-[var(--md-sys-color-primary)] hover:underline"
      >
        {{ t('merchant.promotions.productDiscount.goToProducts') }}
        <UIcon name="i-lucide-chevron-right" class="size-4" />
      </NuxtLink>
    </section>
  </section>
</template>
