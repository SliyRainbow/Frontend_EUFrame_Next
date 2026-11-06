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
import { isWithdrawalStale, requestWithdrawal } from '../../features/commerce/api/merchant-finance'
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
} from '../../features/commerce/presentation/merchant-finance'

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

/** Material Web 的输入事件取值；与站内其它表单一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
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
    if (isWithdrawalStale(error)) emit('stale')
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
    <div class="space-y-4">
      <section
        data-testid="merchant-withdrawal-account"
        class="space-y-0.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm"
      >
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.to`) }}</p>
        <p class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ maskedAccountLabel(account.method, account.accountMask, account.bankName, t) }}
        </p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.holder`, { name: account.holderName }) }}</p>
      </section>

      <dl class="grid grid-cols-2 gap-3 text-sm">
        <div data-testid="merchant-withdrawal-available">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.available`) }}</dt>
          <dd class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.availableAmount, t) }}</dd>
        </div>
        <div data-testid="merchant-withdrawal-minimum">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.minimum`) }}</dt>
          <dd class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(policy.minAmount, t) }}</dd>
        </div>
      </dl>

      <div class="space-y-1">
        <div class="flex items-start gap-2">
          <md-outlined-text-field
            class="min-w-0 flex-1"
            inputmode="decimal"
            autocomplete="off"
            prefix-text="¥"
            data-testid="merchant-withdrawal-amount"
            :label="t(`${DIALOG}.amount`)"
            :value="amount"
            :error="problemMessage !== null || undefined"
            @input="amount = valueFromEvent($event)"
          />
          <md-text-button type="button" class="mt-2 shrink-0" data-testid="merchant-withdrawal-all" @click="fillAll">
            {{ t(`${DIALOG}.all`) }}
          </md-text-button>
        </div>
        <p
          v-if="problemMessage"
          role="alert"
          data-testid="merchant-withdrawal-problem"
          class="text-xs text-[var(--md-sys-color-error)]"
        >
          {{ problemMessage }}
        </p>
      </div>

      <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.hint`) }}</p>
    </div>

    <template #actions>
      <md-text-button type="button" @click="emit('close')">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="merchant-withdrawal-submit"
        :disabled="!canSubmit || undefined"
        @click="submit"
      >
        {{ submitting ? t(`${DIALOG}.submitting`) : t(`${DIALOG}.submit`) }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
