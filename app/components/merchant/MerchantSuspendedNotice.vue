<script setup lang="ts">
/**
 * 店铺不能正常经营时的常驻提示，商户后台各页都摆在标题下方。
 *
 * 两种情形说的话不一样，判据是工作台的两个标记（规则在后端，这里不按 status 自己推）：
 * - 被平台暂停（不能经营、仍能履约）：上新、改商品、回复评价、改店铺资料的入口收起来了，
 *   但已付款的单照样要发、售后照样要答复——提示要把这一半说清楚，否则店主以为什么都不用管了；
 * - 已关闭（不能履约）：整个后台只读，没处理完的售后到期后由系统按规则推进。
 * 不写这条提示，店主只能对着一页没有按钮的列表猜原因。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'

const { t } = useI18n()
const merchant = useMerchantWorkspace()

const message = computed(() => merchant.canFulfilOrders.value ? t('merchant.suspended') : t('merchant.closed'))
</script>

<template>
  <div
    v-if="merchant.suspended.value"
    data-testid="merchant-suspended-notice"
    :data-restriction="merchant.canFulfilOrders.value ? 'suspended' : 'closed'"
    class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm leading-relaxed text-[var(--md-sys-color-on-error-container)]"
  >
    {{ message }}
  </div>
</template>
