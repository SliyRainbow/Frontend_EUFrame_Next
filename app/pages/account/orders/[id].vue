<script setup lang="ts">
/**
 * 买家订单独立详情路由兼容层：
 * 外部直达 `/account/orders/:id`（如结算回跳、消息通知、售后关联单号）自动落回我的订单列表并原地展开详情居中弹窗。
 */
import { definePageMeta, navigateTo } from '#imports'
import { routeParamId } from '../../../utils/id'

definePageMeta({
  middleware: [
    'auth',
    to => navigateTo({
      path: '/account/orders',
      query: { ...to.query, orderId: routeParamId(to.params.id) }
    }, { replace: true })
  ]
})
</script>

<template>
  <div aria-hidden="true" />
</template>
