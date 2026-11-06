<script setup lang="ts">
/**
 * 商品的限时折扣：打几折、从什么时候到什么时候；保存即整份替换，「提前结束」即删掉。
 *
 * <p>折扣期间这件商品所有规格的现金价与积分价都打折（四舍五入，至少 ¥0.01 / 1 积分），折前价成为划线价；
 * 编辑商品看到的仍是原价——别在那里把价改成折后价，折扣一结束就永久降价了。一次最长 31 天，
 * 长期降价请直接改价。下了的单按下单那一刻的价，折扣结束、被删都不影响。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import DateTimeField from '../ui/DateTimeField.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useFeedback } from '../../composables/ui/useFeedback'
import { cancelFlashSale, fetchFlashSale, saveFlashSale } from '../../features/commerce/api/merchant-promotion'
import {
  FLASH_SALE_MAX_DAYS,
  flashSaleProblem,
  promotionStatus,
  rateFromTenths,
  tenthsFromRate,
  type FlashSale
} from '../../features/commerce/model/promotion'
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/local-date-time'

const props = defineProps<{
  /** 要设折扣的商品；null 即关闭。 */
  product: { id: string; title: string } | null
}>()

const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.product?.id]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)

/** 新设折扣的默认时长：一周。 */
const DEFAULT_DAYS = 7

const current = ref<FlashSale | null>(null)
const tenths = ref('')
const startsAt = ref('')
const endsAt = ref('')
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)

const problem = computed(() => flashSaleProblem({
  tenths: tenths.value,
  startsAt: fromLocalDateTimeInput(startsAt.value),
  endsAt: fromLocalDateTimeInput(endsAt.value)
}, new Date()))
const status = computed(() => (current.value
  ? promotionStatus(current.value.startsAt, current.value.endsAt, new Date())
  : null))

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function fill(sale: FlashSale | null) {
  current.value = sale
  const now = Date.now()
  tenths.value = sale ? tenthsFromRate(sale.rate) : ''
  startsAt.value = toLocalDateTimeInput(sale?.startsAt ?? new Date(now).toISOString())
  endsAt.value = toLocalDateTimeInput(sale?.endsAt ?? new Date(now + DEFAULT_DAYS * 86_400_000).toISOString())
}

async function load(productId: string) {
  const request = reads.begin(true)
  loaded.value = false
  failed.value = false
  try {
    const sale = await fetchFlashSale(productId, { apiBase, signal: request.signal })
    if (!request.current()) return
    fill(sale)
    loaded.value = true
  } catch {
    if (request.current()) failed.value = true
  } finally { request.finish() }
}

watch(identity, () => {
  fill(null)
  loaded.value = failed.value = busy.value = false
  if (props.product) void load(props.product.id)
}, { immediate: true, flush: 'sync' })
watch(sessionKey, close, { flush: 'sync' })

function close() {
  reads.invalidate()
  writes.invalidate()
  busy.value = false
  emit('close')
}

async function save() {
  const product = props.product
  const rate = rateFromTenths(tenths.value)
  const starts = fromLocalDateTimeInput(startsAt.value)
  const ends = fromLocalDateTimeInput(endsAt.value)
  if (!loaded.value || !product || problem.value || !rate || !starts || !ends || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await saveFlashSale(product.id, { rate, startsAt: starts, endsAt: ends }, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(result)
    feedback.success(t('merchant.promotions.flashSale.saved'))
    emit('close')
  } catch {
    // 后端的说法由全局错误钩子提示；对话框留着好改
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function end() {
  const product = props.product
  if (!loaded.value || !product || !current.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await cancelFlashSale(product.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(null)
    feedback.success(t('merchant.promotions.flashSale.ended'))
    emit('close')
  } catch {
    // 全局错误钩子已提示
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="product !== null"
    :title="t('merchant.promotions.flashSale.title')"
    icon="i-lucide-zap"
    data-testid="merchant-flash-sale-dialog"
    @close="close"
  >
    <div class="space-y-4">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ product?.title }}
        <span
          v-if="status"
          data-testid="merchant-flash-sale-status"
          class="ml-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)]"
        >{{ t(`merchant.promotions.status.${status}`) }}</span>
      </p>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.flashSale.hint', { days: FLASH_SALE_MAX_DAYS }) }}
      </p>

      <div v-if="failed" role="alert" class="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.promotions.flashSale.loadFailed') }}</span>
        <md-text-button v-if="product" @click="load(product.id)">{{ t('common.retry') }}</md-text-button>
      </div>
      <div v-else-if="!loaded" class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />
      <template v-else>
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-flash-sale-tenths"
          :label="t('merchant.promotions.flashSale.tenths')"
          :suffix-text="t('merchant.promotions.flashSale.tenthsSuffix')"
          :value="tenths"
          inputmode="decimal"
          :error="problem === 'rate' || undefined"
          :error-text="problem === 'rate' ? t('merchant.promotions.flashSale.errors.rate') : undefined"
          @input="tenths = valueFromEvent($event)"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <DateTimeField v-model="startsAt" test-id="merchant-flash-sale-starts-at" :label="t('merchant.promotions.flashSale.startsAt')" />
          <DateTimeField v-model="endsAt" test-id="merchant-flash-sale-ends-at" :label="t('merchant.promotions.flashSale.endsAt')" />
        </div>
        <p
          v-if="problem && problem !== 'rate'"
          data-testid="merchant-flash-sale-problem"
          class="text-sm text-[var(--md-sys-color-error)]"
        >{{ t(`merchant.promotions.flashSale.errors.${problem}`, { days: FLASH_SALE_MAX_DAYS }) }}</p>
      </template>
    </div>

    <template #actions>
      <md-text-button
        v-if="current"
        class="mr-auto"
        data-testid="merchant-flash-sale-end"
        :disabled="busy || undefined"
        @click="end"
      >
        {{ t('merchant.promotions.flashSale.end') }}
      </md-text-button>
      <md-text-button @click="close">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="merchant-flash-sale-save"
        :disabled="!loaded || problem !== null || busy || undefined"
        @click="save"
      >
        {{ t('merchant.promotions.flashSale.save') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
