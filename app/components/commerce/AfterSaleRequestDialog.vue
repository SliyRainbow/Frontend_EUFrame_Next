<script setup lang="ts">
/**
 * 申请售后：选怎么处理（仅退款 / 退货退款）、写原因，并且在提交之前就说清楚钱怎么退、退多少。
 *
 * <p>只列这张单现在允许的类型（由页面按 model 的 afterSaleTypesFor 算好传进来）：没发货的单
 * 只有仅退款，就不画一个点不了的「退货退款」。两种都能选时不预选——选哪种决定买家要不要把货寄回，
 * 该由他自己点；只有一种时直接选上。</p>
 *
 * <p>退款说明与后端同一口径：整单退、原路退回（积分退积分、余额退余额、在线支付退回原付款账户）。
 * 误点遮罩关掉时写了一半的原因留着，再打开还在；提交成功才清空。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import AfterSaleEvidenceUploader from './AfterSaleEvidenceUploader.vue'
import OrderLineThumbnail from './OrderLineThumbnail.vue'
import OrderPrice from './OrderPrice.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { isAfterSaleConflict, requestAfterSale } from '../../features/commerce/api/afterSale'
import {
  AFTER_SALE_TEXT_MAX_LENGTH,
  MAX_AFTER_SALE_REQUESTS_PER_ORDER,
  type AfterSale,
  type AfterSaleType
} from '../../features/commerce/model/afterSale'
import type { Order } from '../../features/commerce/model/order'
import { orderRefundValue, refundExplanation } from '../../features/commerce/presentation/afterSale'
import { orderTotalPrice } from '../../features/commerce/presentation/order'
import { textOf } from '../../utils/controlValue'

const props = withDefaults(defineProps<{
  open: boolean
  order: Order
  /** 这张单现在允许的类型，页面按 afterSaleTypesFor 算好；为空时对话框不该被打开。 */
  types: AfterSaleType[]
  /** 这张单还能申请几次（含这一次）。 */
  remaining: number
  /** 内嵌于订单详情弹窗中切换显示，不额外叠加第二层弹窗。 */
  embedded?: boolean
}>(), {
  embedded: false
})

const emit = defineEmits<{
  close: []
  submitted: [afterSale: AfterSale]
  /** 后端说页面过时了（已有进行中的、次数用完、过了期限……）：页面重拉订单与售后。 */
  stale: []
}>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const type = ref<AfterSaleType | null>(null)
const reason = ref('')
const evidenceAssetIds = ref<string[]>([])
const uploadingEvidence = ref(false)
const submitting = ref(false)
const { sessionKey } = useAuthSession()
const owner = computed(() => JSON.stringify([sessionKey.value, props.order.id]))
const identity = computed(() => JSON.stringify([owner.value, props.open]))
const requests = useRequestScope(identity)
watch(identity, () => { submitting.value = false }, { flush: 'sync' })
watch(owner, () => {
  reason.value = ''
  evidenceAssetIds.value = []
  type.value = props.types.length === 1 ? props.types[0]! : null
}, { flush: 'sync' })

/** 允许的类型变了（或第一次打开）：只有一种就选上，选中的那种不再允许就清掉。 */
watch(() => [props.open, props.types] as const, ([open, types]) => {
  if (!open) return
  if (types.length === 1) type.value = types[0]!
  else if (type.value !== null && !types.includes(type.value)) type.value = null
}, { immediate: true })

const reasonLength = computed(() => reason.value.trim().length)
const canSubmit = computed(() => props.open && type.value !== null
  && props.types.includes(type.value)
  && reasonLength.value > 0
  && reasonLength.value <= AFTER_SALE_TEXT_MAX_LENGTH
  && !uploadingEvidence.value
  && !submitting.value)

const refundText = computed(() => props.order.paymentMethod
  ? refundExplanation(props.order.paymentMethod, orderRefundValue(props.order), t)
  : null)

function typeKey(value: AfterSaleType): string {
  return value.toLowerCase()
}

async function submit() {
  const chosen = type.value
  if (!chosen || !canSubmit.value) return
  const request = requests.begin()
  submitting.value = true
  try {
    const payload = {
      orderId: props.order.id,
      type: chosen,
      reason: reason.value.trim(),
      ...(evidenceAssetIds.value.length ? { evidenceAssetIds: evidenceAssetIds.value } : {})
    }
    const afterSale = await requestAfterSale(payload, { apiBase, signal: request.signal })
    if (!request.current()) return
    reason.value = ''
    evidenceAssetIds.value = []
    feedback.success(t('pages.afterSales.request.submitted'))
    emit('submitted', afterSale)
  } catch (error) {
    // 后端的说法（这张单已有进行中的售后、次数用完……）由全局错误钩子提示；草稿留着。
    // 409 说明页面是按旧状态画的，让页面重拉，按钮才会跟着变
    if (request.current() && isAfterSaleConflict(error)) emit('stale')
  } finally {
    if (request.current()) submitting.value = false
    request.finish()
  }
}
</script>

<template>
  <div v-if="embedded && open" data-testid="after-sale-request-dialog" class="flex min-w-0 flex-col overflow-x-hidden">
    <!-- 顶部关联商品与退回金额快照条：与订单详情视图共享同一视觉语言，过渡自然不跳戏 -->
    <div class="flex items-center gap-3 border-b border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 dark:border-slate-800">
      <OrderLineThumbnail
        v-if="order.lines[0]"
        :src="order.lines[0].imageUrl"
        :alt="order.lines[0].productTitle"
        size="sm"
        fallback-icon="i-lucide-package"
      />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ order.lines[0]?.productTitle ?? order.orderNo }}
          <span v-if="order.lines.length > 1" class="ml-1 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
            ({{ t('pages.orders.itemCount', { count: order.lines.reduce((s, l) => s + l.quantity, 0) }) }})
          </span>
        </p>
        <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span v-if="order.merchantName">{{ order.merchantName }} · </span><span class="font-mono tabular-nums">{{ order.orderNo }}</span>
        </p>
      </div>
      <div class="shrink-0 text-right">
        <span class="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.paidAmount') }}</span>
        <OrderPrice v-bind="orderTotalPrice(order)" class="text-base font-bold text-[var(--md-sys-color-primary)]" />
      </div>
    </div>

    <div class="space-y-3.5 px-5 py-4">
      <section class="space-y-1.5">
        <h3 class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.afterSales.request.typeLabel') }}
        </h3>
        <div
          role="radiogroup"
          :aria-label="t('pages.afterSales.request.typeLabel')"
          :class="types.length > 1 ? 'grid gap-2.5 sm:grid-cols-2' : 'space-y-2'"
        >
          <label
            v-for="option in types"
            :key="option"
            :data-testid="`after-sale-request-type-${typeKey(option)}`"
            :class="[
              'flex cursor-pointer items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 transition-colors',
              option === type
                ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/30'
                : 'border-slate-200/80 bg-[var(--ef-content-card-surface)]/40 hover:bg-[var(--ef-content-card-surface)] dark:border-slate-800'
            ]"
          >
            <md-radio
              name="after-sale-request-type"
              class="mt-0.5 shrink-0"
              :aria-label="t(`pages.afterSales.type.${typeKey(option)}`)"
              :checked="option === type || undefined"
              @change="type = option"
            />
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t(`pages.afterSales.type.${typeKey(option)}`) }}
              </span>
              <span class="mt-0.5 block text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`pages.afterSales.typeHint.${typeKey(option)}`) }}
              </span>
            </span>
          </label>
        </div>
      </section>

      <div class="ui-dialog-field-group">
        <div class="flex items-center justify-between gap-2">
          <label class="ui-dialog-field-label" for="after-sale-reason-embedded">{{ t('pages.afterSales.request.reason') }}</label>
          <span
            data-testid="after-sale-request-reason-count"
            class="text-xs tabular-nums"
            :class="reasonLength > AFTER_SALE_TEXT_MAX_LENGTH ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
          >
            {{ t('pages.afterSales.request.reasonCount', { count: reasonLength, max: AFTER_SALE_TEXT_MAX_LENGTH }) }}
          </span>
        </div>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            id="after-sale-reason-embedded"
            rows="3"
            required
            data-testid="after-sale-request-reason"
            :placeholder="t('pages.afterSales.request.reasonPlaceholder')"
            :value="reason"
            :maxlength="AFTER_SALE_TEXT_MAX_LENGTH"
            class="ui-dialog-field__input"
            @input="reason = textOf($event)"
          />
        </div>
      </div>

      <AfterSaleEvidenceUploader
        v-model="evidenceAssetIds"
        :disabled="submitting"
        test-id-prefix="after-sale-request-evidence"
        @uploading-change="uploadingEvidence = $event"
      />

      <section
        v-if="refundText"
        data-testid="after-sale-request-refund"
        class="flex items-start gap-2.5 rounded-2xl bg-[var(--ef-content-card-surface)]/60 px-3.5 py-2.5 text-xs"
      >
        <div class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
          <UIcon name="i-lucide-undo-2" class="size-3.5" />
        </div>
        <div class="min-w-0 flex-1 space-y-0.5">
          <p class="font-medium text-[var(--md-sys-color-on-surface)]">
            {{ refundText }}
          </p>
          <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.afterSales.request.wholeOrder') }}
          </p>
        </div>
      </section>
    </div>

    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-[var(--ef-content-card-surface)]/35 px-5 py-3 dark:border-slate-800">
      <p data-testid="after-sale-request-remaining" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.afterSales.request.remaining', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER, count: remaining }) }}
      </p>
      <div class="ml-auto flex items-center gap-2">
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="after-sale-request-submit"
          :disabled="!canSubmit"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="submit"
        >
          {{ submitting ? t('pages.afterSales.request.submitting') : t('pages.afterSales.request.submit') }}
        </button>
      </div>
    </footer>
  </div>

  <ModalDialog
    v-else-if="!embedded"
    :open="open"
    :title="t('pages.afterSales.request.title')"
    icon="i-lucide-heart-handshake"
    max-width="34rem"
    data-testid="after-sale-request-dialog"
    @close="emit('close')"
  >
    <div class="space-y-5">
      <section class="space-y-2">
        <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.afterSales.request.typeLabel') }}
        </h3>
        <div role="radiogroup" :aria-label="t('pages.afterSales.request.typeLabel')" class="space-y-1.5">
          <label
            v-for="option in types"
            :key="option"
            :data-testid="`after-sale-request-type-${typeKey(option)}`"
            :class="[
              'flex cursor-pointer items-start gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2.5 transition-colors hover:bg-[var(--md-sys-color-surface-container)]',
              option === type
                ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)]'
                : 'border-[var(--md-sys-color-outline-variant)]'
            ]"
          >
            <md-radio
              name="after-sale-request-type"
              class="mt-0.5 shrink-0"
              :aria-label="t(`pages.afterSales.type.${typeKey(option)}`)"
              :checked="option === type || undefined"
              @change="type = option"
            />
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                {{ t(`pages.afterSales.type.${typeKey(option)}`) }}
              </span>
              <span class="mt-0.5 block text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`pages.afterSales.typeHint.${typeKey(option)}`) }}
              </span>
            </span>
          </label>
        </div>
      </section>

      <div class="ui-dialog-field-group">
        <div class="flex items-center justify-between gap-2">
          <label class="ui-dialog-field-label" for="after-sale-reason-modal">{{ t('pages.afterSales.request.reason') }}</label>
          <span
            data-testid="after-sale-request-reason-count"
            class="text-xs tabular-nums"
            :class="reasonLength > AFTER_SALE_TEXT_MAX_LENGTH ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
          >
            {{ t('pages.afterSales.request.reasonCount', { count: reasonLength, max: AFTER_SALE_TEXT_MAX_LENGTH }) }}
          </span>
        </div>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            id="after-sale-reason-modal"
            rows="4"
            required
            data-testid="after-sale-request-reason"
            :placeholder="t('pages.afterSales.request.reasonPlaceholder')"
            :value="reason"
            :maxlength="AFTER_SALE_TEXT_MAX_LENGTH"
            class="ui-dialog-field__input"
            @input="reason = textOf($event)"
          />
        </div>
      </div>

      <AfterSaleEvidenceUploader
        v-model="evidenceAssetIds"
        :disabled="submitting"
        test-id-prefix="after-sale-request-evidence"
        @uploading-change="uploadingEvidence = $event"
      />

      <section
        v-if="refundText"
        data-testid="after-sale-request-refund"
        class="space-y-1 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm"
      >
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.afterSales.request.refundTitle') }}
        </h3>
        <p class="text-[var(--md-sys-color-on-surface)]">
          {{ refundText }}
        </p>
        <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.afterSales.request.wholeOrder') }}
        </p>
      </section>

      <p data-testid="after-sale-request-remaining" class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.afterSales.request.remaining', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER, count: remaining }) }}
      </p>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="after-sale-request-submit"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ submitting ? t('pages.afterSales.request.submitting') : t('pages.afterSales.request.submit') }}
      </button>
    </template>
  </ModalDialog>
</template>
