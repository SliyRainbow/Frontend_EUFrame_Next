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
import { cancelProductDiscount, fetchProductDiscount, saveProductDiscount } from '../../features/commerce/api/merchantPromotion'
import {
  PRODUCT_DISCOUNT_MAX_DAYS,
  PRODUCT_DISCOUNT_NAME_MAX_LENGTH,
  productDiscountProblem,
  promotionStatus,
  rateFromTenths,
  tenthsFromRate,
  type ProductDiscount
} from '../../features/commerce/model/promotion'
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/localDateTime'
import { selectedOf } from '../../utils/controlValue'

const props = defineProps<{
  /** 要设折扣的商品；null 即关闭。 */
  product: { id: string, title: string } | null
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
const loading = ref(false)
const failed = ref(false)
const busy = ref(false)

const problem = computed(() => !ongoing.value && !fromLocalDateTimeInput(endsAt.value)
  ? 'window'
  : productDiscountProblem({
      name: name.value,
      tenths: tenths.value,
      startsAt: fromLocalDateTimeInput(startsAt.value),
      endsAt: ongoing.value ? null : fromLocalDateTimeInput(endsAt.value)
    }, new Date()))
const status = computed(() => (current.value
  ? promotionStatus(current.value.startsAt, current.value.endsAt, new Date())
  : null))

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
  loading.value = true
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
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

watch(identity, () => {
  fill(null)
  loaded.value = loading.value = failed.value = busy.value = false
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
    <div class="ui-dialog-form">
      <p class="m-0 px-0.5 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ product?.title }}
        <span
          v-if="status"
          data-testid="merchant-product-discount-status"
          class="ml-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)]"
        >{{ t(`merchant.promotions.status.${status}`) }}</span>
      </p>
      <p class="ui-dialog-lead">
        {{ t('merchant.promotions.productDiscount.hint', { days: PRODUCT_DISCOUNT_MAX_DAYS }) }}
      </p>

      <LoadErrorState v-if="failed" compact :pending="loading" :message="t('merchant.promotions.productDiscount.loadFailed')" :retryable="Boolean(product)" @retry="product && load(product.id)" />
      <div v-else-if="!loaded" class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />
      <template v-else>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.promotions.productDiscount.name') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="name"
              type="text"
              data-testid="merchant-product-discount-name"
              :placeholder="t('merchant.promotions.productDiscount.name')"
              :maxlength="PRODUCT_DISCOUNT_NAME_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.promotions.productDiscount.name')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.promotions.productDiscount.tenths') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="tenths"
              type="text"
              inputmode="decimal"
              data-testid="merchant-product-discount-tenths"
              :placeholder="t('merchant.promotions.productDiscount.tenths')"
              :aria-invalid="problem === 'rate' || undefined"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.promotions.productDiscount.tenths')"
            >
            <span class="shrink-0 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.promotions.productDiscount.tenthsSuffix') }}</span>
          </label>
          <p v-if="problem === 'rate'" class="ui-dialog-error">
            {{ t('merchant.promotions.productDiscount.errors.rate') }}
          </p>
        </div>
        <label class="flex cursor-pointer items-center gap-3 px-0.5 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-switch data-testid="merchant-product-discount-ongoing" :selected="ongoing" @change="ongoing = selectedOf($event)" />
          {{ t('merchant.promotions.productDiscount.ongoing') }}
        </label>
        <div class="grid gap-3.5 sm:grid-cols-2">
          <DateTimeField v-model="startsAt" test-id="merchant-product-discount-starts-at" :label="t('merchant.promotions.productDiscount.startsAt')" />
          <DateTimeField v-if="!ongoing" v-model="endsAt" test-id="merchant-product-discount-ends-at" :label="t('merchant.promotions.productDiscount.endsAt')" />
        </div>
        <p
          v-if="problem && problem !== 'rate'"
          data-testid="merchant-product-discount-problem"
          class="ui-dialog-error"
        >
          {{ t(`merchant.promotions.productDiscount.errors.${problem}`, { days: PRODUCT_DISCOUNT_MAX_DAYS }) }}
        </p>
      </template>
    </div>

    <template #actions>
      <button
        v-if="current"
        type="button"
        class="ui-dialog-btn ui-dialog-btn--text mr-auto !text-[var(--md-sys-color-error)]"
        data-testid="merchant-product-discount-end"
        :disabled="busy"
        @click="end"
      >
        {{ t('merchant.promotions.productDiscount.end') }}
      </button>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="merchant-product-discount-save"
        :disabled="!loaded || problem !== null || busy"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="save"
      >
        {{ t('merchant.promotions.productDiscount.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
