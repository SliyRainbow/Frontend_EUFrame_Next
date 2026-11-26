<script setup lang="ts">
/**
 * 后台订单独立详情路由（兼容从售后、退款核对或新标签页直接打开 `/admin/commerce/orders/:id`）：
 * 内容完全复用右侧抽屉同款的 `AdminOrderDetailPanel`，避免维护两份模板。
 */
import { computed } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../../components/content/common/PageHeader.vue'
import AdminOrderDetailPanel from '../../../../components/admin/commerce/AdminOrderDetailPanel.vue'
import { useSeo } from '../../../../composables/ui/useSeo'
import { routeParamId } from '../../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.orders.detail'
const { t } = useI18n()
const route = useRoute()

const orderId = computed(() => routeParamId(route.params.id))
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function onFilterMerchant(merchantId: string) {
  void navigateTo({ path: '/admin/commerce/orders', query: { merchantId } })
}
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-order-detail-page" class="space-y-5">
    <PageHeader icon="i-lucide-receipt-text" :title="t(`${PAGE}.title`)">
      <template #actions>
        <md-outlined-button
          type="button"
          data-testid="admin-order-detail-back"
          @click="navigateTo('/admin/commerce/orders')"
        >
          <UIcon slot="icon" name="i-lucide-arrow-left" />
          {{ t(`${PAGE}.back`) }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <div class="mx-auto max-w-4xl">
      <AdminOrderDetailPanel
        :order-id="orderId"
        @filter-merchant="onFilterMerchant"
      />
    </div>
  </section>
</template>
