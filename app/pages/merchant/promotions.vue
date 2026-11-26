<script setup lang="ts">
/**
 * 商户平台 · 促销：店铺满减与商品折扣入口。
 *
 * 两种促销均由店铺承担，买家在商品页、购物车与结算时看到的价格与下单实收一致；店铺暂停或关闭期间只读。
 */
import { onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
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
    <PageHeader
      icon="i-lucide-badge-percent"
      :title="t('merchant.promotions.title')"
      :description="t('merchant.promotions.description')"
    />

    <MerchantSuspendedNotice />

    <MerchantSpendDiscountForm :readonly="merchant.suspended.value" />

    <section
      data-testid="merchant-promotions-product-discount"
      class="flex flex-wrap items-center justify-between gap-4 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-6"
    >
      <div class="flex min-w-0 items-start gap-3.5">
        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/60 text-[var(--md-sys-color-primary)]">
          <UIcon name="i-lucide-percent" class="size-5" />
        </span>
        <div class="min-w-0 space-y-1">
          <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.promotions.productDiscount.title') }}
          </h2>
          <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.promotions.productDiscount.whereToSet') }}
          </p>
        </div>
      </div>

      <NuxtLink
        to="/merchant/products"
        data-testid="merchant-promotions-to-products"
        class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)]"
      >
        <UIcon name="i-lucide-package" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span>{{ t('merchant.promotions.productDiscount.goToProducts') }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
      </NuxtLink>
    </section>
  </section>
</template>
