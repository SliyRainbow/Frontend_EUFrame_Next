<script setup lang="ts">
/**
 * 商户平台 layout。
 *
 * 与管理后台同构：AppShell 是同一份外壳，只注入差异化的导航与品牌名，
 * 侧栏折叠 / 移动端抽屉等交互不必重写。
 *
 * 路由守卫通过 `definePageMeta({ middleware: ['merchant'] })` 在每个页面声明，
 * 而不是在 layout 里全局注入——这是 Nuxt 官方推荐的「页面级元数据」模式，
 * 让守卫和页面写在同一个文件里（与 admin layout 同一做法）。
 *
 * 为什么是独立平台而不是账号中心的一个 tab：商户后台的读者、权限与信息密度
 * 都与「我的账号」不同——卖家在这里管订单、发货、上架，和买家查自己的钱包
 * 是两件事，塞进同一套导航只会让两边都变窄。
 */
import { computed, onMounted } from 'vue'
import AppShell from '../components/layout/AppShell.vue'
import {
  MERCHANT_AFTER_SALE_BADGE_KEY,
  MERCHANT_PENDING_SHIPMENT_BADGE_KEY,
  navigationGroupsForMerchant
} from '../config/merchant-navigation'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../composables/commerce/useMerchantOrderSummary'
import { useMerchantAfterSaleSummary } from '../composables/commerce/useMerchantAfterSaleSummary'

const merchant = useMerchantWorkspace()
const visibleNavigationGroups = computed(() => navigationGroupsForMerchant(merchant.isMerchant.value))

// 待发货数与售后待办只在商户端取；其它 layout 不碰商户接口。
const summary = useMerchantOrderSummary()
const afterSales = useMerchantAfterSaleSummary()
const navigationBadges = computed(() => ({
  [MERCHANT_PENDING_SHIPMENT_BADGE_KEY]: summary.pendingShipment.value,
  [MERCHANT_AFTER_SALE_BADGE_KEY]: afterSales.total.value
}))

onMounted(() => {
  void merchant.ensureLoaded()
  void summary.ensureLoaded()
  void afterSales.ensureLoaded()
})
</script>

<template>
  <AppShell
    data-layout-scope="merchant"
    :navigation-groups="visibleNavigationGroups"
    :navigation-badges="navigationBadges"
    brand-label-key="merchant.brand"
    mode="merchant"
  >
    <slot />
  </AppShell>
</template>
