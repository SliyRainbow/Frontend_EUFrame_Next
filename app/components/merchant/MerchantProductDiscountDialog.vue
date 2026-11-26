<script setup lang="ts">
import LoadErrorState from '../ui/LoadErrorState.vue'
/**
 * 商品折扣编辑器：维护活动名称、折扣率和生效时间，支持长期有效。
 * 保存时整份替换，取消时删除活动；原始规格价格与已下订单均由各自用例维护。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import DateTimeField from '../ui/DateTimeField.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { cancelProductDiscount, fetchProductDiscount, saveProductDiscount } from '../../features/commerce/api/merchant-promotion'
import {
  PRODUCT_DISCOUNT_MAX_DAYS,
  PRODUCT_DISCOUNT_NAME_MAX_LENGTH,
  productDiscountProblem,
  promotionStatus,
  rateFromTenths,
  tenthsFromRate,
  type ProductDiscount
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

const current = ref<ProductDiscount | null>(null)
const name = ref('')
const ongoing = ref(false)
const tenths = ref('')
const startsAt = ref('')
const endsAt = ref('')
const loaded = ref(false)
const failed = ref(false)
const busy = ref(false)

const problem = computed(() => !ongoing.value && !fromLocalDateTimeInput(endsAt.value) ? 'window' : productDiscountProblem({
  name: name.value,
  tenths: tenths.value,
  startsAt: fromLocalDateTimeInput(startsAt.value),
  endsAt: ongoing.value ? null : fromLocalDateTimeInput(endsAt.value)
}, new Date()))
const status = computed(() => (current.value
  ? promotionStatus(current.value.startsAt, current.value.endsAt, new Date())
  : null))

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function selectedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected === true
}

function fill(sale: ProductDiscount | null) {
  current.value = sale
  name.value = sale?.name ?? ''
  ongoing.value = sale !== null && sale.endsAt === null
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
    const sale = await fetchProductDiscount(productId, { apiBase, signal: request.signal })
    if (!request.current()) return
    fill(sale)
    loaded.value = true
  } catch (error) {
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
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
  const ends = ongoing.value ? null : fromLocalDateTimeInput(endsAt.value)
  if (!loaded.value || !product || problem.value || !rate || !starts || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await saveProductDiscount(product.id, { name: name.value.trim() || null, rate, startsAt: starts, endsAt: ends }, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(result)
    feedback.success(t('merchant.promotions.productDiscount.saved'))
    emit('close')
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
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
    await cancelProductDiscount(product.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(null)
    feedback.success(t('merchant.promotions.productDiscount.ended'))
    emit('close')
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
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
    :title="t('merchant.promotions.productDiscount.title')"
    icon="i-lucide-zap"
    data-testid="merchant-product-discount-dialog"
    @close="close"
  >
    <div class="space-y-4">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ product?.title }}
        <span
          v-if="status"
          data-testid="merchant-product-discount-status"
          class="ml-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)]"
        >{{ t(`merchant.promotions.status.${status}`) }}</span>
      </p>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.productDiscount.hint', { days: PRODUCT_DISCOUNT_MAX_DAYS }) }}
      </p>

      <LoadErrorState v-if="failed" compact :message="t('merchant.promotions.productDiscount.loadFailed')" :retryable="Boolean(product)" @retry="product && load(product.id)" />
      <div v-else-if="!loaded" class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />
      <template v-else>
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-product-discount-name"
          :label="t('merchant.promotions.productDiscount.name')"
          :value="name"
          :maxlength="PRODUCT_DISCOUNT_NAME_MAX_LENGTH"
          @input="name = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-product-discount-tenths"
          :label="t('merchant.promotions.productDiscount.tenths')"
          :suffix-text="t('merchant.promotions.productDiscount.tenthsSuffix')"
          :value="tenths"
          inputmode="decimal"
          :error="problem === 'rate' || undefined"
          :error-text="problem === 'rate' ? t('merchant.promotions.productDiscount.errors.rate') : undefined"
          @input="tenths = valueFromEvent($event)"
        />
        <label class="flex cursor-pointer items-center gap-3 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-switch data-testid="merchant-product-discount-ongoing" :selected="ongoing" @change="ongoing = selectedFromEvent($event)" />
          {{ t('merchant.promotions.productDiscount.ongoing') }}
        </label>
        <div class="grid gap-4 sm:grid-cols-2">
          <DateTimeField v-model="startsAt" test-id="merchant-product-discount-starts-at" :label="t('merchant.promotions.productDiscount.startsAt')" />
          <DateTimeField v-if="!ongoing" v-model="endsAt" test-id="merchant-product-discount-ends-at" :label="t('merchant.promotions.productDiscount.endsAt')" />
        </div>
        <p
          v-if="problem && problem !== 'rate'"
          data-testid="merchant-product-discount-problem"
          class="text-sm text-[var(--md-sys-color-error)]"
        >{{ t(`merchant.promotions.productDiscount.errors.${problem}`, { days: PRODUCT_DISCOUNT_MAX_DAYS }) }}</p>
      </template>
    </div>

    <template #actions>
      <md-text-button
        v-if="current"
        class="mr-auto"
        data-testid="merchant-product-discount-end"
        :disabled="busy || undefined"
        @click="end"
      >
        {{ t('merchant.promotions.productDiscount.end') }}
      </md-text-button>
      <md-text-button @click="close">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="merchant-product-discount-save"
        :disabled="!loaded || problem !== null || busy || undefined"
        @click="save"
      >
        {{ t('merchant.promotions.productDiscount.save') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
