<script setup lang="ts">
/**
 * 提现认领、人工打款登记及驳回对话框。
 *
 * 认领前确认操作，后续操作按经办人权限执行。完整收款账户仅保留在本组件，关闭、切换记录或过期响应时清除。
 * 状态修改成功或发生版本冲突后通知列表刷新。
 */
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminCopyableText from './AdminCopyableText.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  isAdminWithdrawalStale,
  markWithdrawalPaid,
  rejectWithdrawal,
  startWithdrawalPayout
} from '../../../features/commerce/api/withdrawalAdmin'
import { fetchMerchantFunds } from '../../../features/commerce/api/merchantAdmin'
import {
  PAYMENT_REFERENCE_MAX_LENGTH,
  WITHDRAWAL_REJECT_REASON_MAX_LENGTH,
  type AdminWithdrawal,
  type MerchantFunds,
  type WithdrawalPayout
} from '../../../features/commerce/model/settlement'
import { useMoneyFormatter } from '../../../composables/commerce/useMoneyFormatter'

const props = defineProps<{
  /** 要打款的提现；null 即关闭。 */
  withdrawal: AdminWithdrawal | null
  /** start：还在排队，先二次确认再认领；continue：已是你认领的，直接再取一次账户。 */
  mode: 'start' | 'continue'
}>()

const emit = defineEmits<{
  close: []
  /** 这笔提现的状态变了（认领、登记打款、驳回），或者页面过时了：页面据此重拉列表。 */
  changed: []
}>()

const PAGE = 'admin.withdrawals'

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey } = useAuthSession()
const requests = useRequestScope(sessionKey)

type Step = 'confirm' | 'loading' | 'payout' | 'paid' | 'reject'

const step = ref<Step>('confirm')
/** 户名与完整账号。只在这里，关掉即清空。 */
const payout = shallowRef<WithdrawalPayout | null>(null)
const funds = ref<MerchantFunds | null>(null)
const fundsPending = ref(false)
const fundsFailed = ref(false)
const reference = ref('')
const reason = ref('')
const busy = ref(false)
/** 每次打开（或换一笔）加一：回来晚了的请求据此判断弹窗是不是还是发起它时的那一次。 */
let session = 0

/** 正在办的这一笔：取到账户后以后端返回的为准（状态、经办人、开始打款时间都是新的）。 */
const current = computed<AdminWithdrawal | null>(() => payout.value?.withdrawal ?? props.withdrawal)

const title = computed(() => (current.value ? t(`${PAGE}.payout.title`, { withdrawalNo: current.value.withdrawalNo }) : ''))

const referenceValid = computed(() => {
  const length = reference.value.trim().length
  return length > 0 && length <= PAYMENT_REFERENCE_MAX_LENGTH
})

const reasonValid = computed(() => {
  const length = reason.value.trim().length
  return length > 0 && length <= WITHDRAWAL_REJECT_REASON_MAX_LENGTH
})

/** 一家店同时只有一笔提现在办：提现中应当正好是这一笔的金额。 */
const fundsMismatch = computed(() => {
  const withdrawal = payout.value?.withdrawal
  if (!funds.value || !withdrawal) return false
  return Number(funds.value.withdrawingAmount) !== Number(withdrawal.amount)
})

function reset() {
  payout.value = null
  funds.value = null
  fundsPending.value = false
  fundsFailed.value = false
  reference.value = ''
  reason.value = ''
  busy.value = false
  step.value = 'confirm'
}

watch(() => props.withdrawal, (withdrawal) => {
  session += 1
  reset()
  if (withdrawal && props.mode === 'continue') void claim()
}, { immediate: true })
watch(sessionKey, () => { session += 1; reset(); emit('close') }, { flush: 'sync' })
onScopeDispose(() => { session += 1; reset() })

function handleError(error: unknown) {
  // 弹窗里就地提示，置 silent 阻止全局 http-errors 插件再弹一次
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

/** 页面过时了：提示、让页面重拉；弹窗还是这一次的就关掉。 */
function settleStale(opened: number) {
  emit('changed')
  if (opened === session) emit('close')
}

/** 认领并取账户（continue 时只是再取一次）。 */
async function claim() {
  const target = props.withdrawal
  if (!target || busy.value) return
  const opened = session
  const request = requests.begin()
  const claiming = props.mode === 'start'
  busy.value = true
  step.value = 'loading'
  try {
    const result = await startWithdrawalPayout(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    // 认领已经在后端生效：不管弹窗还开不开着，列表都该重拉
    if (claiming) emit('changed')
    // 弹窗已经关了（或换了一笔）：这份账户直接丢掉，不留在任何地方
    if (opened !== session) return
    payout.value = result
    step.value = 'payout'
    void loadFunds(result.withdrawal.merchantId, opened)
  } catch (error) {
    if (!request.current()) return
    handleError(error)
    if (isAdminWithdrawalStale(error)) settleStale(opened)
    else if (opened === session) {
      // 认领没成：回到确认这一步可以再试；再取账户没成就关掉，列表上点「继续打款」再来
      if (claiming) step.value = 'confirm'
      else emit('close')
    }
  } finally {
    if (request.current() && opened === session) busy.value = false
    request.finish()
  }
}

async function loadFunds(merchantId: string, opened: number) {
  const request = requests.begin()
  fundsPending.value = true
  fundsFailed.value = false
  try {
    const result = await fetchMerchantFunds(merchantId, { apiBase, signal: request.signal })
    if (request.current() && opened === session) funds.value = result
  } catch (error) {
    // 核对是辅助信息：只在核对区说明，不弹全局错误
    if (error instanceof ApiError) error.silent = true
    if (request.current() && opened === session) fundsFailed.value = true
  } finally {
    if (request.current() && opened === session) fundsPending.value = false
    request.finish()
  }
}

function enter(next: 'paid' | 'reject') {
  step.value = next
  reference.value = ''
  reason.value = ''
}

function back() {
  step.value = 'payout'
}

function close() {
  session += 1
  reset()
  emit('close')
}

/** 登记与驳回：成功提示、重拉、关掉；页面过时了同样重拉并关掉；别的失败留在这一步可以改了再试。 */
async function finish(action: (id: string, signal: AbortSignal) => Promise<AdminWithdrawal>, doneKey: string) {
  const target = payout.value?.withdrawal
  if (!target || busy.value) return
  const opened = session
  const request = requests.begin()
  busy.value = true
  try {
    const result = await action(target.id, request.signal)
    if (!request.current()) return
    feedback.success(t(doneKey, { withdrawalNo: result.withdrawalNo }))
    emit('changed')
    if (opened === session) emit('close')
  } catch (error) {
    if (!request.current()) return
    handleError(error)
    if (isAdminWithdrawalStale(error)) settleStale(opened)
  } finally {
    if (request.current() && opened === session) busy.value = false
    request.finish()
  }
}

function submitPaid() {
  if (!referenceValid.value) return
  const text = reference.value.trim()
  return finish((id, signal) => markWithdrawalPaid(id, text, { apiBase, signal }), `${PAGE}.payout.paid.done`)
}

function submitReject() {
  if (!reasonValid.value) return
  const text = reason.value.trim()
  return finish((id, signal) => rejectWithdrawal(id, text, { apiBase, signal }), `${PAGE}.reject.done`)
}

const money = useMoneyFormatter()

function merchantLabel(withdrawal: AdminWithdrawal): string {
  return withdrawal.merchantName ?? t('admin.commerce.unknownMerchant', { id: withdrawal.merchantId })
}
</script>

<template>
  <ModalDialog
    :open="withdrawal !== null"
    :title="title"
    icon="i-lucide-banknote"
    max-width="36rem"
    data-testid="admin-withdrawal-payout-dialog"
    @close="close"
  >
    <!-- 二次确认：取出完整账号之后这笔就是你的了 -->
    <div v-if="step === 'confirm' && withdrawal" class="space-y-4 text-sm" data-testid="admin-withdrawal-payout-step-confirm">
      <div
        data-testid="admin-withdrawal-payout-warning"
        class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
      >
        <p class="font-semibold">
          {{ t(`${PAGE}.payout.warningTitle`) }}
        </p>
        <p>{{ t(`${PAGE}.payout.warning`) }}</p>
      </div>
      <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[6rem_minmax(0,1fr)]">
        <dt class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.payout.fields.withdrawalNo`) }}
        </dt>
        <dd class="font-mono text-xs">
          {{ withdrawal.withdrawalNo }}
        </dd>
        <dt class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.payout.fields.merchant`) }}
        </dt>
        <dd>{{ merchantLabel(withdrawal) }}</dd>
        <dt class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.payout.fields.amount`) }}
        </dt>
        <dd class="font-medium tabular-nums">
          {{ money(withdrawal.amount) }}
        </dd>
        <dt class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.payout.fields.account`) }}
        </dt>
        <dd>
          {{ t(`admin.commerce.payoutMethod.${withdrawal.payoutMethod}`) }} · <span class="font-mono">{{ withdrawal.accountMask }}</span>
          <span v-if="withdrawal.bankName" class="text-[var(--md-sys-color-on-surface-variant)]"> · {{ withdrawal.bankName }}</span>
        </dd>
      </dl>
    </div>

    <div v-else-if="step === 'loading'" class="grid min-h-40 place-items-center" data-testid="admin-withdrawal-payout-loading">
      <md-circular-progress indeterminate :aria-label="t(`${PAGE}.payout.loading`)" />
    </div>

    <div v-else-if="payout" class="space-y-4 text-sm" :data-testid="`admin-withdrawal-payout-step-${step}`">
      <!-- 转账要用的：金额、户名、完整账号（可复制）、方式与开户行、店铺 -->
      <template v-if="step === 'payout'">
        <p class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 leading-6">
          {{ t(`${PAGE}.payout.claimedHint`) }}
        </p>
        <dl
          data-testid="admin-withdrawal-payout-details"
          class="grid gap-x-4 gap-y-2 rounded-[var(--md-sys-shape-medium)] p-3 sm:grid-cols-[6rem_minmax(0,1fr)]"
        >
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.amount`) }}
          </dt>
          <dd data-testid="admin-withdrawal-payout-amount" class="text-lg font-semibold tabular-nums">
            {{ money(payout.withdrawal.amount) }}
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.method`) }}
          </dt>
          <dd>{{ t(`admin.commerce.payoutMethod.${payout.withdrawal.payoutMethod}`) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.holder`) }}
          </dt>
          <dd data-testid="admin-withdrawal-payout-holder" class="font-medium">
            {{ payout.holderName }}
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.accountNo`) }}
          </dt>
          <dd>
            <AdminCopyableText
              :value="payout.accountNo"
              :label="t(`${PAGE}.payout.fields.accountNo`)"
              test-id="admin-withdrawal-payout-account"
            />
          </dd>
          <template v-if="payout.withdrawal.bankName">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.payout.fields.bank`) }}
            </dt>
            <dd data-testid="admin-withdrawal-payout-bank">
              {{ payout.withdrawal.bankName }}
            </dd>
          </template>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.merchant`) }}
          </dt>
          <dd>{{ merchantLabel(payout.withdrawal) }}</dd>
        </dl>

        <!-- 核对：提现中应当正好是这一笔 -->
        <section
          data-testid="admin-withdrawal-payout-funds"
          class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3"
        >
          <h3 class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.funds.title`) }}
          </h3>
          <p v-if="fundsPending" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.funds.loading`) }}
          </p>
          <p v-else-if="fundsFailed" data-testid="admin-withdrawal-payout-funds-failed" class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.funds.failed`) }}
          </p>
          <template v-else-if="funds">
            <dl class="grid grid-cols-2 gap-3">
              <div>
                <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t(`${PAGE}.payout.funds.available`) }}
                </dt>
                <dd data-testid="admin-withdrawal-payout-available" class="font-medium tabular-nums">
                  {{ money(funds.availableAmount) }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t(`${PAGE}.payout.funds.withdrawing`) }}
                </dt>
                <dd data-testid="admin-withdrawal-payout-withdrawing" class="font-medium tabular-nums">
                  {{ money(funds.withdrawingAmount) }}
                </dd>
              </div>
            </dl>
            <p
              v-if="fundsMismatch"
              data-testid="admin-withdrawal-payout-funds-mismatch"
              class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-error-container)] p-2 text-xs leading-5 text-[var(--md-sys-color-on-error-container)]"
            >
              {{ t(`${PAGE}.payout.funds.mismatch`, { withdrawing: money(funds.withdrawingAmount), amount: money(payout.withdrawal.amount) }) }}
            </p>
            <p v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.payout.funds.match`) }}
            </p>
          </template>
        </section>
      </template>

      <!-- 登记打款：钱已经转出去了，记下流水号 -->
      <template v-else-if="step === 'paid'">
        <dl class="grid gap-x-4 gap-y-1.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.amount`) }}
          </dt>
          <dd class="font-medium tabular-nums">
            {{ money(payout.withdrawal.amount) }}
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.holder`) }}
          </dt>
          <dd>{{ payout.holderName }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.payout.fields.accountNo`) }}
          </dt>
          <dd class="break-all font-mono text-xs">
            {{ payout.accountNo }}
          </dd>
        </dl>
        <p
          data-testid="admin-withdrawal-payout-consequence"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
        >
          {{ t(`${PAGE}.payout.paid.consequence`) }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.payout.paid.reference`) }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="reference"
              type="text"
              data-testid="admin-withdrawal-payout-reference"
              :placeholder="t(`${PAGE}.payout.paid.reference`)"
              required
              :maxlength="PAYMENT_REFERENCE_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t(`${PAGE}.payout.paid.reference`)"
            >
          </label>
          <p class="ui-dialog-field__hint m-0">
            {{ t(`${PAGE}.payout.paid.referenceHint`, { max: PAYMENT_REFERENCE_MAX_LENGTH }) }}
          </p>
        </div>
      </template>

      <!-- 驳回：只有钱确实没转出去才行；原因写给店主 -->
      <template v-else-if="step === 'reject'">
        <div
          data-testid="admin-withdrawal-payout-consequence"
          class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] p-3 leading-6 text-[var(--md-sys-color-on-error-container)]"
        >
          <p class="font-semibold">
            {{ t(`${PAGE}.payout.rejectWarning`) }}
          </p>
          <p>{{ t(`${PAGE}.reject.consequence`) }}</p>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.reject.reason`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="reason"
              data-testid="admin-withdrawal-payout-reason"
              rows="3"
              :placeholder="t(`${PAGE}.reject.reason`)"
              required
              :maxlength="WITHDRAWAL_REJECT_REASON_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t(`${PAGE}.reject.reason`)"
            />
          </label>
          <p class="ui-dialog-field__hint m-0">
            {{ t(`${PAGE}.reject.reasonHint`, { max: WITHDRAWAL_REJECT_REASON_MAX_LENGTH }) }}
          </p>
        </div>
      </template>
    </div>

    <template #actions>
      <template v-if="step === 'confirm'">
        <button type="button" data-testid="admin-withdrawal-payout-cancel" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="admin-withdrawal-payout-claim" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="claim">
          {{ t(`${PAGE}.payout.claim`) }}
        </button>
      </template>
      <button v-else-if="step === 'loading'" type="button" data-testid="admin-withdrawal-payout-close" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
        {{ t(`${PAGE}.payout.close`) }}
      </button>
      <template v-else-if="step === 'payout'">
        <button type="button" data-testid="admin-withdrawal-payout-close" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
          {{ t(`${PAGE}.payout.close`) }}
        </button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-withdrawal-payout-to-reject"
          :disabled="busy"
          @click="enter('reject')"
        >
          {{ t(`${PAGE}.payout.toReject`) }}
        </button>
        <button type="button" data-testid="admin-withdrawal-payout-to-paid" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="enter('paid')">
          {{ t(`${PAGE}.payout.toPaid`) }}
        </button>
      </template>
      <template v-else>
        <button type="button" data-testid="admin-withdrawal-payout-back" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--text" @click="back">
          {{ t(`${PAGE}.payout.back`) }}
        </button>
        <button
          v-if="step === 'paid'"
          type="button"
          data-testid="admin-withdrawal-payout-submit"
          :disabled="!referenceValid || busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="submitPaid"
        >
          {{ t(`${PAGE}.payout.paid.confirm`) }}
        </button>
        <button
          v-else
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-withdrawal-payout-submit"
          :disabled="!reasonValid || busy"
          @click="submitReject"
        >
          {{ t(`${PAGE}.reject.confirm`) }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
