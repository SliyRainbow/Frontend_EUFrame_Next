<script setup lang="ts">
/**
 * 商品页的限时折扣条：「限时 8.5 折 · 距结束 2 天 03:04:05」。
 *
 * <p>价格已经是折后价，这里不碰价钱；到点后只提示「折扣已结束，刷新查看最新价格」——
 * 前端自己把价换回去，就是在替后端定价。秒数在挂载之后才开始走：服务端渲染的那一刻与浏览器接手时的秒数不同，
 * 首屏先写截止时间，免得水合对不上。</p>
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ActiveFlashSale } from '../../features/commerce/model/promotion'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import { countdownLabel, countdownParts, flashSaleLabel } from '../../features/commerce/presentation/promotion'

const props = defineProps<{ sale: ActiveFlashSale }>()
const emit = defineEmits<{ refresh: [] }>()

const { t, locale } = useI18n()

/** 挂载前为 null：此时只写截止时间。 */
const now = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

function stop() {
  if (timer) clearInterval(timer)
  timer = null
}

onMounted(() => {
  now.value = Date.now()
  timer = setInterval(() => { now.value = Date.now() }, 1000)
})
onBeforeUnmount(stop)

/** undefined：还没挂载；null：已经结束。 */
const remaining = computed(() => (now.value === null ? undefined : countdownParts(props.sale.endsAt, now.value)))
watch(remaining, (parts) => { if (parts === null) stop() })

const endsAtLabel = computed(() => formatOrderTime(props.sale.endsAt, locale.value))
</script>

<template>
  <div
    data-testid="flash-sale-banner"
    class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-sm text-[var(--md-sys-color-on-error-container)]"
  >
    <span class="inline-flex items-center gap-1 font-semibold">
      <UIcon name="i-lucide-zap" class="size-4" aria-hidden="true" />
      {{ flashSaleLabel(sale.rate, t) }}
    </span>
    <template v-if="remaining === null">
      <span data-testid="flash-sale-ended">{{ t('pages.market.flashSale.ended') }}</span>
      <button type="button" data-testid="flash-sale-refresh" class="font-medium underline underline-offset-2" @click="emit('refresh')">
        {{ t('pages.market.flashSale.refresh') }}
      </button>
    </template>
    <span v-else-if="remaining" data-testid="flash-sale-countdown" class="tabular-nums">
      {{ t('pages.market.flashSale.endsIn', { time: countdownLabel(remaining, t) }) }}
    </span>
    <span v-else data-testid="flash-sale-ends-at">{{ t('pages.market.flashSale.endsAt', { time: endsAtLabel }) }}</span>
  </div>
</template>
