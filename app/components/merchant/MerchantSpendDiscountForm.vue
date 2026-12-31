<script setup lang="ts">
import LoadErrorState from '../ui/LoadErrorState.vue'
/**
 * 促销页的「满减」：几档「满 X 元减 Y 元」与活动起止，整份保存；撤掉即提前结束。
 *
 * <p>买家一张单取够得着的最高一档，只减现金（积分付的单不减）；门槛按限时折扣之后的商品金额判断，
 * 包邮门槛按减过之后的金额判断——这些都在后端算，这里只管把设置填对（规则与后端同口径，见 model/promotion）。
 * 满减由店铺承担。店铺暂停或关闭期间能看不能改。</p>
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import StatusBadge, { type StatusTone } from '../ui/StatusBadge.vue'
import DateTimeField from '../ui/DateTimeField.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import {
  cancelSpendDiscount,
  fetchSpendDiscount,
  saveSpendDiscount
} from '../../features/commerce/api/merchantPromotion'
import {
  SPEND_DISCOUNT_MAX_TIERS,
  promotionStatus,
  spendDiscountProblem,
  type SpendDiscount,
  type SpendDiscountTier
} from '../../features/commerce/model/promotion'
import { spendDiscountTiersLabel } from '../../features/commerce/presentation/promotion'
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../utils/localDateTime'
import { textOf } from '../../utils/controlValue'

const props = withDefaults(defineProps<{ readonly?: boolean }>(), { readonly: false })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey, isAuthenticated } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
let mounted = false

/** 服务端现在的那一份；没设为 null。 */
const current = ref<SpendDiscount | null>(null)
const tiers = ref<SpendDiscountTier[]>([{ threshold: '', discount: '' }])
const startsAt = ref('')
const endsAt = ref('')
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
const busy = ref(false)
const withdrawConfirmOpen = ref(false)

/** 表单此刻描述的满减。 */
const draft = computed<SpendDiscount>(() => ({
  tiers: tiers.value.map(tier => ({ threshold: tier.threshold.trim(), discount: tier.discount.trim() })),
  startsAt: fromLocalDateTimeInput(startsAt.value),
  endsAt: fromLocalDateTimeInput(endsAt.value)
}))
const problem = computed(() => spendDiscountProblem(draft.value, new Date()))
const preview = computed(() => (problem.value ? null : spendDiscountTiersLabel(draft.value, t)))
const status = computed(() => (current.value
  ? promotionStatus(current.value.startsAt, current.value.endsAt, new Date())
  : null))
const statusTone = computed<StatusTone>(() => {
  if (status.value === 'running') return 'success'
  if (status.value === 'upcoming') return 'info'
  return 'neutral'
})

function fill(discount: SpendDiscount | null) {
  current.value = discount
  tiers.value = discount ? discount.tiers.map(tier => ({ ...tier })) : [{ threshold: '', discount: '' }]
  startsAt.value = toLocalDateTimeInput(discount?.startsAt ?? null)
  endsAt.value = toLocalDateTimeInput(discount?.endsAt ?? null)
}

async function load() {
  const request = reads.begin(true)
  loading.value = true
  failed.value = false
  try {
    const result = await fetchSpendDiscount({ apiBase, signal: request.signal })
    if (!request.current()) return
    fill(result)
    loaded.value = true
  } catch (error) {
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

function addTier() {
  if (tiers.value.length < SPEND_DISCOUNT_MAX_TIERS) tiers.value.push({ threshold: '', discount: '' })
}

function removeTier(index: number) {
  if (tiers.value.length > 1) tiers.value.splice(index, 1)
}

async function save() {
  if (!loaded.value || props.readonly || problem.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await saveSpendDiscount(draft.value, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(result)
    feedback.success(t('merchant.promotions.spendDiscount.saved'))
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
    // 后端的说法由全局错误钩子提示；表单内容留着好改
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function withdraw() {
  if (!loaded.value || props.readonly || !current.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await cancelSpendDiscount({ apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    fill(null)
    feedback.success(t('merchant.promotions.spendDiscount.withdrawn'))
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
    // 全局错误钩子已提示
  } finally {
    if (request.current()) {
      busy.value = false
      withdrawConfirmOpen.value = false
    }
    request.finish()
  }
}

watch(sessionKey, () => {
  fill(null)
  loaded.value = loading.value = failed.value = busy.value = withdrawConfirmOpen.value = false
  if (mounted && isAuthenticated.value) void load()
}, { flush: 'sync' })
onMounted(() => { mounted = true; void load() })
</script>

<template>
  <section
    data-testid="merchant-spend-discount"
    class="space-y-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-6"
    aria-labelledby="merchant-spend-discount-heading"
  >
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="space-y-1">
        <h2 id="merchant-spend-discount-heading" class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.promotions.spendDiscount.title') }}
        </h2>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.promotions.spendDiscount.hint') }}
        </p>
      </div>
      <StatusBadge
        v-if="status"
        data-testid="merchant-spend-discount-status"
        :tone="statusTone"
        :label="t(`merchant.promotions.status.${status}`)"
      />
    </header>

    <LoadErrorState v-if="failed" compact :pending="loading" :message="t('merchant.promotions.spendDiscount.loadFailed')" retry-test-id="merchant-spend-discount-retry" @retry="load" />

    <div v-else-if="!loaded" class="ef-shimmer h-40 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />

    <form v-else data-testid="merchant-spend-discount-form" class="space-y-4" @submit.prevent="save">
      <p v-if="readonly" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.readOnly') }}
      </p>

      <ol class="space-y-3">
        <li
          v-for="(tier, index) in tiers"
          :key="index"
          :data-testid="`merchant-spend-discount-tier-${index}`"
          class="flex flex-wrap items-center gap-3"
        >
          <md-outlined-text-field
            class="min-w-0 flex-1"
            :data-testid="`merchant-spend-discount-threshold-${index}`"
            :label="t('merchant.promotions.spendDiscount.threshold')"
            :value="tier.threshold"
            inputmode="decimal"
            prefix-text="¥"
            :disabled="readonly || undefined"
            @input="tier.threshold = textOf($event)"
          />
          <md-outlined-text-field
            class="min-w-0 flex-1"
            :data-testid="`merchant-spend-discount-discount-${index}`"
            :label="t('merchant.promotions.spendDiscount.discount')"
            :value="tier.discount"
            inputmode="decimal"
            prefix-text="¥"
            :disabled="readonly || undefined"
            @input="tier.discount = textOf($event)"
          />
          <md-icon-button
            v-if="!readonly && tiers.length > 1"
            type="button"
            :data-testid="`merchant-spend-discount-remove-${index}`"
            :aria-label="t('merchant.promotions.spendDiscount.removeTier')"
            @click="removeTier(index)"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </md-icon-button>
        </li>
      </ol>
      <md-text-button
        v-if="!readonly && tiers.length < SPEND_DISCOUNT_MAX_TIERS"
        type="button"
        data-testid="merchant-spend-discount-add"
        @click="addTier"
      >
        {{ t('merchant.promotions.spendDiscount.addTier', { max: SPEND_DISCOUNT_MAX_TIERS }) }}
      </md-text-button>

      <div class="grid gap-4 sm:grid-cols-2">
        <DateTimeField
          v-model="startsAt"
          test-id="merchant-spend-discount-starts-at"
          :label="t('merchant.promotions.spendDiscount.startsAt')"
          :disabled="readonly"
          optional
        />
        <DateTimeField
          v-model="endsAt"
          test-id="merchant-spend-discount-ends-at"
          :label="t('merchant.promotions.spendDiscount.endsAt')"
          :disabled="readonly"
          optional
        />
      </div>

      <p
        v-if="problem"
        data-testid="merchant-spend-discount-problem"
        class="text-sm text-[var(--md-sys-color-error)]"
      >
        {{ t(`merchant.promotions.spendDiscount.errors.${problem}`, { max: SPEND_DISCOUNT_MAX_TIERS }) }}
      </p>
      <p v-else-if="preview" data-testid="merchant-spend-discount-preview" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.promotions.spendDiscount.preview', { label: preview }) }}
      </p>

      <div v-if="!readonly" class="flex flex-wrap gap-2">
        <md-filled-button data-testid="merchant-spend-discount-save" type="submit" :disabled="problem !== null || busy || undefined">
          {{ t('merchant.promotions.spendDiscount.save') }}
        </md-filled-button>
        <md-outlined-button
          v-if="current"
          type="button"
          data-testid="merchant-spend-discount-withdraw"
          :disabled="busy || undefined"
          @click="withdrawConfirmOpen = true"
        >
          {{ t('merchant.promotions.spendDiscount.withdraw') }}
        </md-outlined-button>
      </div>
    </form>

    <ConfirmDialog
      :open="withdrawConfirmOpen"
      test-id="merchant-spend-discount-withdraw-dialog"
      confirm-test-id="merchant-spend-discount-withdraw-confirm"
      tone="danger"
      :title="t('merchant.promotions.spendDiscount.withdrawConfirmTitle')"
      :message="t('merchant.promotions.spendDiscount.withdrawConfirmMessage')"
      :confirm-label="t('merchant.promotions.spendDiscount.withdraw')"
      :submitting="busy"
      @close="!busy && (withdrawConfirmOpen = false)"
      @confirm="withdraw"
    />
  </section>
</template>
