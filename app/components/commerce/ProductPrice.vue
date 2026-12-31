<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { formatMoneyAmount } from '../../utils/amount'
import { priceOptionsLabel } from '../../features/commerce/presentation/order'

type GsapInstance = typeof import('gsap')['gsap']

let gsapModule: GsapInstance | null = null
let gsapPromise: Promise<GsapInstance> | null = null

function loadGsap(): Promise<GsapInstance> {
  if (gsapModule) return Promise.resolve(gsapModule)
  gsapPromise ??= import('gsap')
    .then((mod) => {
      gsapModule = mod.gsap
      return mod.gsap
    })
    .catch((error) => {
      gsapPromise = null
      throw error
    })
  return gsapPromise
}

const props = withDefaults(defineProps<{
  amount?: string | null
  points?: number | null
  animated?: boolean
}>(), { amount: null, points: null, animated: false })

const { t } = useI18n()
const reducedMotion = useReducedMotion()
const exactAmount = computed(() => formatMoneyAmount(props.amount))
const accessiblePrice = computed(() => priceOptionsLabel(props.amount, props.points, t))
const display = reactive({ cents: 0, points: 0 })
const settled = ref(true)

/** 仅对展示值插值；首次加载、币种改变或减少动态效果时直接使用精确目标值。 */
watch([() => props.amount, () => props.points, () => props.animated, reducedMotion],
  ([amount, points, animated, reduced], previous, onCleanup) => {
    const cents = amount === null ? 0 : Number(exactAmount.value.replace('.', ''))
    const nextPoints = points ?? 0
    const sameCurrencies = previous.length > 0
      && (amount === null) === (previous[0] === null)
      && (points === null) === (previous[1] === null)
      && (previous[0] === null || Number.isSafeInteger(Number(formatMoneyAmount(previous[0]).replace('.', ''))))
      && (previous[1] === null || Number.isSafeInteger(previous[1]))
    const safeTargets = Number.isSafeInteger(cents) && cents >= 0 && Number.isSafeInteger(nextPoints) && nextPoints >= 0
    if (!animated || reduced || !sameCurrencies || !safeTargets || (display.cents === cents && display.points === nextPoints)) {
      display.cents = safeTargets ? cents : 0
      display.points = safeTargets ? nextPoints : 0
      settled.value = true
      return
    }
    settled.value = false
    let cancelled = false
    let tween: ReturnType<GsapInstance['to']> | null = null
    onCleanup(() => {
      cancelled = true
      tween?.kill()
    })

    const startTween = (gsap: GsapInstance) => {
      if (cancelled) return
      tween = gsap.to(display, {
        cents, points: nextPoints, duration: 0.35, ease: 'power2.out',
        onComplete: () => {
          if (!cancelled) settled.value = true
        }
      })
    }

    if (gsapModule) {
      startTween(gsapModule)
      return
    }

    void loadGsap()
      .then(startTween)
      .catch(() => {
        if (cancelled) return
        display.cents = cents
        display.points = nextPoints
        settled.value = true
      })
  }, { immediate: true })

const moneyText = computed(() => {
  const cents = String(Math.round(display.cents)).padStart(3, '0')
  const amount = settled.value ? exactAmount.value : `${cents.slice(0, -2)}.${cents.slice(-2)}`
  return amount.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
})
const pointsText = computed(() => String(settled.value ? props.points : Math.round(display.points)))
</script>

<template>
  <span class="product-price">
    <span class="sr-only">{{ accessiblePrice }}</span>
    <span v-if="amount !== null" class="product-price__option" aria-hidden="true">
      <span class="product-price__symbol" data-price-currency="money">¥</span>
      <span data-price-amount="money">{{ moneyText }}</span>
    </span>
    <span v-if="amount !== null && points !== null" class="product-price__separator" aria-hidden="true">{{ t('pages.market.card.priceSeparator') }}</span>
    <span v-if="points !== null" class="product-price__option" :title="t('pages.market.card.points', { points })" aria-hidden="true">
      <UIcon name="i-lucide-coins" class="product-price__points" data-price-currency="points" />
      <span data-price-amount="points">{{ pointsText }}</span>
    </span>
  </span>
</template>

<style scoped>
.product-price { display: inline-flex; max-width: 100%; flex-wrap: wrap; align-items: baseline; gap: .2em .35em; font-variant-numeric: tabular-nums; }
.product-price__option { display: inline-flex; min-width: 0; max-width: 100%; align-items: baseline; gap: .15em; overflow-wrap: anywhere; }
.product-price__option > [data-price-amount] { min-width: 0; }
.product-price__symbol { flex: none; font-size: max(.75rem, .55em); font-weight: 500; }
.product-price__points { align-self: center; flex: none; width: max(.75rem, .65em); height: max(.75rem, .65em); }
.product-price__separator { font-size: max(.75rem, .5em); font-weight: 400; color: var(--md-sys-color-on-surface-variant); }
</style>
