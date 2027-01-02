<script setup lang="ts">
/**
 * 商户平台布局，复用 AppShell 并注入商户导航和品牌。
 *
 * 页面通过路由元数据声明商户守卫，经营权限由业务用例和后端校验。
 */
import { computed, onMounted } from 'vue'
import { useRoute } from '#imports'
import AppShell from '../components/layout/AppShell.vue'
import {
  MERCHANT_AFTER_SALE_BADGE_KEY,
  MERCHANT_PENDING_SHIPMENT_BADGE_KEY,
  navigationGroupsForMerchant,
  resolveMerchantBreadcrumbs
} from '../config/merchantNavigation'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../composables/commerce/useMerchantOrderSummary'
import { useMerchantAfterSaleSummary } from '../composables/commerce/useMerchantAfterSaleSummary'

const route = useRoute()
const merchant = useMerchantWorkspace()
const visibleNavigationGroups = computed(() => navigationGroupsForMerchant(merchant.isMerchant.value))
const breadcrumbs = computed(() => resolveMerchantBreadcrumbs(route.path))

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
    :breadcrumbs="breadcrumbs"
    brand-label-key="merchant.brand"
    mode="merchant"
  >
    <slot />
  </AppShell>
</template>
