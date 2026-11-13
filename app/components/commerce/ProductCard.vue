<script setup lang="ts">
/**
 * 店面商品卡，展示方形封面、当前报价、规格及卖家信息。
 *
 * 复用共享主题和卡片交互规则，商品占位与作品媒介占位分别定义。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { hasPrice, type StorefrontProduct } from '../../features/commerce/model/storefront'
import { flashSaleLabel } from '../../features/commerce/presentation/promotion'

const props = defineProps<{ data: StorefrontProduct }>()

const { t } = useI18n()

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const detailHref = computed(() => `/market/${encodeURIComponent(props.data.id)}`)

/**
 * 起售价。
 *
 * 现金价与积分价同时存在时是「二选一」而不是加总，所以用「或」连接——
 * 写成 "¥39.90 + 500 积分" 会让买家以为要同时付。
 */
const priceParts = computed(() => {
  const parts: string[] = []
  if (props.data.minPriceAmount !== null) {
    parts.push(t('pages.market.card.money', { amount: props.data.minPriceAmount }))
  }
  if (props.data.minPricePoints !== null) {
    parts.push(t('pages.market.card.points', { points: props.data.minPricePoints }))
  }
  return parts
})
const priced = computed(() => hasPrice(props.data))

/**
 * 划线原价。后端已经保证它高于现价且与现价同出一条规格，这里直接画。
 * 纯积分商品没有现金现价可比，不画划线价——否则就是拿积分价跟现金原价比。
 */
const originalPrice = computed(() => {
  if (props.data.originalAmount === null || props.data.minPriceAmount === null) return null
  return t('pages.market.card.money', { amount: props.data.originalAmount })
})

/**
 * 折扣角标。
 *
 * <p>同时给出「折」与「% off」两个数：中文说"8 折"，英文说"20% off"，
 * 指的是同一个折扣但是互补的两个数字，一个参数换不出另一个
 * （i18n 的消息串里没法做算术）。各语言各取所需。</p>
 */
const discountLabel = computed(() => {
  const original = props.data.originalAmount
  const current = props.data.minPriceAmount
  if (original === null || current === null) return null
  const ratio = Number(current) / Number(original)
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio >= 1) return null
  // 8.0 折要写成 "8 折"，8.5 折要保留那位小数
  const tenths = Math.round(ratio * 100) / 10
  return t('pages.market.card.discount', {
    tenths: Number.isInteger(tenths) ? tenths : tenths.toFixed(1),
    percent: Math.round((1 - ratio) * 100)
  })
})

/** 限时折扣中：角标写「限时几折」，取后端给的折扣率，而不是拿现价与划线价倒推。 */
const flashSaleBadge = computed(() => (props.data.flashSale ? flashSaleLabel(props.data.flashSale.rate, t) : null))

/** 多规格才提示：单规格商品写"1 种规格"是废话。 */
const skuCountLabel = computed(() =>
  props.data.skuCount > 1 ? t('pages.market.card.skuCount', { count: props.data.skuCount }) : null)
</script>

<template>
  <NuxtLink
    data-testid="product-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex h-full min-w-0 flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-200/60 bg-[var(--md-sys-color-surface-container-low)] transition-colors hover:border-slate-300 dark:border-slate-800/80 dark:hover:border-slate-700"
  >
    <div
      data-testid="product-card-thumb"
      class="product-card-media relative aspect-square w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
    >
      <img
        v-if="hasCover"
        decoding="async"
        data-testid="product-card-cover"
        class="absolute inset-0 h-full w-full object-cover"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <div
        v-else
        data-testid="product-card-cover-placeholder"
        class="absolute inset-0 grid place-items-center text-slate-400 dark:text-slate-500"
        role="img"
        :aria-label="data.title"
      >
        <UIcon name="i-lucide-package" class="size-8" />
      </div>

      <!-- 折扣角标压在右上：它是价格信息，但放在价格行里会把那一行挤成三段 -->
      <span
        v-if="flashSaleBadge"
        data-testid="product-card-flash-sale"
        class="absolute right-2 top-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-[var(--md-sys-color-error)] px-2 py-0.5 text-[11px] font-bold text-[var(--md-sys-color-on-error)]"
      ><UIcon name="i-lucide-zap" class="size-3" aria-hidden="true" />{{ flashSaleBadge }}</span>
      <span
        v-else-if="discountLabel"
        data-testid="product-card-discount"
        class="absolute right-2 top-2 z-10 rounded-full bg-[var(--md-sys-color-error)] px-2 py-0.5 text-[11px] font-bold text-[var(--md-sys-color-on-error)]"
      >{{ discountLabel }}</span>

      <!-- 售罄遮罩：不下架但买不到，说清楚比让人点进去才发现好 -->
      <div
        v-if="data.soldOut"
        data-testid="product-card-sold-out"
        class="absolute inset-0 z-10 grid place-items-center bg-slate-950/45 backdrop-blur-[1px]"
      >
        <span class="rounded-full bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-1 text-xs font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.market.card.soldOut') }}
        </span>
      </div>
    </div>

    <div class="flex flex-1 flex-col justify-between p-3">
      <div class="min-w-0">
        <h3
          data-testid="product-card-title"
          class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >{{ data.title }}</h3>

        <p
          data-testid="product-card-price"
          class="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-base font-bold text-[var(--md-sys-color-primary)]"
        >
          <template v-if="priced">
            <template v-for="(part, index) in priceParts" :key="part">
              <span
                v-if="index > 0"
                class="text-xs font-normal text-slate-400"
              >{{ t('pages.market.card.priceSeparator') }}</span>
              <span>{{ part }}</span>
            </template>
            <span class="text-[11px] font-normal text-slate-400">{{ t('pages.market.card.from') }}</span>
            <span
              v-if="originalPrice"
              data-testid="product-card-original-price"
              class="text-xs font-normal text-slate-400 line-through"
            >{{ originalPrice }}</span>
          </template>
          <span v-else class="text-sm font-medium text-slate-400">{{ t('pages.market.card.noPrice') }}</span>
        </p>
      </div>

      <div
        data-testid="product-card-meta"
        class="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-800/80 dark:text-slate-500"
      >
        <span class="inline-flex min-w-0 items-center gap-1.5">
          <MerchantAvatar :src="data.merchantAvatarUrl" :name="data.merchantName" size="xs" />
          <span class="truncate font-medium text-slate-600 dark:text-slate-300">
            {{ data.merchantName ?? t('pages.market.card.unknownSeller') }}
          </span>
        </span>
        <span
          v-if="skuCountLabel"
          data-testid="product-card-sku-count"
          class="shrink-0 whitespace-nowrap"
        >{{ skuCountLabel }}</span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped>
[data-testid="product-card"] {
  --product-card-radius: var(--md-sys-shape-extra-large);
}

.product-card-media,
.product-card-media > img {
  border-radius: var(--product-card-radius);
}
</style>
