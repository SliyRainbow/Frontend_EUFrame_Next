<script setup lang="ts">
/**
 * 申请提现（对话框）：钱打到哪个账户（打码后的样子）、能提多少、单笔下限，填金额或一键「全部提现」。
 *
 * <p>页面只在 model 的 withdrawalBlocker 放行时才打开它（有账户、没有一笔在处理、可提现够下限）。
 * 金额合不合规只看 model 的 withdrawalAmountProblem（与后端同一规则），就地说明、不合规时不能提交；
 * 还没填的时候不报错。金额照填的十进制字符串送（去掉首尾空白），不经 number。</p>
 *
 * <p>后端说页面过时（409：已有一笔在处理、可提现不够……；或 400：下限刚被平台调高）时通知页面重拉，
 * 后端的说法照常由全局错误钩子提示。误关后再打开，填了一半的金额还在；提交成功才清空。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import { isMerchantWithdrawalStale, requestWithdrawal } from '../../features/commerce/api/merchantFinance'
import {
  withdrawalAmountProblem,
  type MerchantFunds,
  type PayoutAccount,
  type Withdrawal,
  type WithdrawalPolicy
} from '../../features/commerce/model/settlement'
import {
  fullWithdrawalAmount,
  maskedAccountLabel,
  moneyLabel
} from '../../features/commerce/presentation/merchantFinance'

const props = defineProps<{
  open: boolean
  /** 钱打到哪：申请那一刻后端快照的就是它。 */
  account: PayoutAccount
  funds: Pick<MerchantFunds, 'availableAmount'>
  policy: WithdrawalPolicy
}>()

const emit = defineEmits<{
  close: []
  submitted: [withdrawal: Withdrawal]
  /** 后端说页面上的数过时了：页面重拉概况与记录。 */
  stale: []
}>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const DIALOG = 'merchant.finance.withdraw'

const amount = ref('')
const submitting = ref(false)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(() => JSON.stringify([sessionKey.value, props.open]))
watch(() => props.open, () => { submitting.value = false }, { flush: 'sync' })
watch(sessionKey, () => {
  amount.value = ''
  submitting.value = false
  emit('close')
}, { flush: 'sync' })

const problem = computed(() => withdrawalAmountProblem(amount.value, props.funds.availableAmount, props.policy))

/** 还没填时不报错（只是不能提交）；填了才按 model 的判定说哪里不对。 */
const problemMessage = computed(() => {
  if (!amount.value.trim() || problem.value === null) return null
  return t(`${DIALOG}.problem.${problem.value}`, {
    min: moneyLabel(props.policy.minAmount, t),
    available: moneyLabel(props.funds.availableAmount, t)
  })
})

const canSubmit = computed(() => problem.value === null && !submitting.value)

function fillAll() {
  amount.value = fullWithdrawalAmount(props.funds.availableAmount)
}

async function submit() {
  if (!canSubmit.value) return
  const request = requests.begin()
  if (!request.current()) return
  submitting.value = true
  try {
    const withdrawal = await requestWithdrawal(amount.value.trim(), { apiBase, signal: request.signal })
    if (!request.current()) return
    amount.value = ''
    feedback.success(t(`${DIALOG}.submitted`))
    emit('submitted', withdrawal)
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    // 已有一笔在处理、可提现不够、下限刚调高……页面是按旧数画的：让页面重拉，按钮跟着变
    if (isMerchantWithdrawalStale(error)) emit('stale')
  } finally {
    if (request.current()) submitting.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="t(`${DIALOG}.title`)"
    icon="i-lucide-banknote"
    max-width="30rem"
    data-testid="merchant-withdrawal-dialog"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <section
        data-testid="merchant-withdrawal-account"
        class="space-y-0.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm"
      >
        <p class="m-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${DIALOG}.to`) }}
        </p>
        <p class="m-0 font-medium text-[var(--md-sys-color-on-surface)]">
          {{ maskedAccountLabel(account.method, account.accountMask, account.bankName, t) }}
        </p>
        <p class="m-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${DIALOG}.holder`, { name: account.holderName }) }}
        </p>
      </section>

      <dl class="grid grid-cols-2 gap-3 px-0.5 text-sm">
        <div data-testid="merchant-withdrawal-available">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${DIALOG}.available`) }}
          </dt>
          <dd class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
            {{ moneyLabel(funds.availableAmount, t) }}
          </dd>
        </div>
        <div data-testid="merchant-withdrawal-minimum">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${DIALOG}.minimum`) }}
          </dt>
          <dd class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
            {{ moneyLabel(policy.minAmount, t) }}
          </dd>
        </div>
      </dl>

      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${DIALOG}.amount`) }}</span>
        <div class="flex items-center gap-2">
          <label class="ui-dialog-field ui-dialog-field--with-icon min-w-0 flex-1">
            <span class="ui-dialog-field__icon text-sm font-semibold">¥</span>
            <input
              v-model="amount"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              data-testid="merchant-withdrawal-amount"
              :placeholder="t(`${DIALOG}.amount`)"
              :aria-invalid="problemMessage !== null || undefined"
              class="ui-dialog-field__input"
              :aria-label="t(`${DIALOG}.amount`)"
            >
          </label>
          <button
            type="button"
            data-testid="merchant-withdrawal-all"
            class="ui-dialog-btn ui-dialog-btn--tonal !h-12 !rounded-[var(--md-sys-shape-medium)]"
            @click="fillAll"
          >
            {{ t(`${DIALOG}.all`) }}
          </button>
        </div>
        <p
          v-if="problemMessage"
          role="alert"
          data-testid="merchant-withdrawal-problem"
          class="ui-dialog-error"
        >
          {{ problemMessage }}
        </p>
      </div>

      <p class="ui-dialog-field__hint m-0">
        {{ t(`${DIALOG}.hint`) }}
      </p>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="merchant-withdrawal-submit"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ submitting ? t(`${DIALOG}.submitting`) : t(`${DIALOG}.submit`) }}
      </button>
    </template>
  </ModalDialog>
</template>
