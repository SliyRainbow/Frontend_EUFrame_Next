<script setup lang="ts">
/**
 * 收款账户（对话框）：平台打款打到哪。整份替换——收款方式、户名、账号，银行卡还要开户行。
 *
 * <p>后端只回打码后的样子（户名露第一个字、账号露后四位），所以修改时户名与账号不预填：
 * 拿打码的值去保存会把「张*」存成户名。收款方式与开户行不敏感，照原样预填。
 * 每次打开都从当前账户重新开始——完整账号不在表单里留到下一次。</p>
 *
 * <p>长度上限与后端一致（模型常量）；银行卡必须有开户行，支付宝不送开户行（接口层置 null）。
 * 账号格式（去掉空白后至少 4 位）由后端判，说法由全局错误钩子提示，表单内容留着好改。
 * 修改不影响已经申请的提现：它们存的是申请那一刻的账户。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import { savePayoutAccount } from '../../features/commerce/api/merchantFinance'
import {
  PAYOUT_ACCOUNT_NO_MAX_LENGTH,
  PAYOUT_BANK_NAME_MAX_LENGTH,
  PAYOUT_HOLDER_NAME_MAX_LENGTH,
  type PayoutAccount,
  type PayoutMethod
} from '../../features/commerce/model/settlement'
import { payoutMethodLabel } from '../../features/commerce/presentation/merchantFinance'

const props = defineProps<{
  open: boolean
  /** 当前的账户（打码后的样子）；还没设时为 null。 */
  account: PayoutAccount | null
}>()

const emit = defineEmits<{
  close: []
  saved: [account: PayoutAccount]
}>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const FORM = 'merchant.finance.accountForm'
const METHODS: PayoutMethod[] = ['ALIPAY', 'BANK_CARD']

const method = ref<PayoutMethod>('ALIPAY')
const holderName = ref('')
const accountNo = ref('')
const bankName = ref('')
const saving = ref(false)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(() => JSON.stringify([sessionKey.value, props.open]))
watch(sessionKey, () => {
  holderName.value = accountNo.value = bankName.value = ''
  saving.value = false
  emit('close')
}, { flush: 'sync' })

/** 打开时从当前账户重新开始：方式与开户行预填，户名与账号留空（只有打码后的值）。 */
watch(() => props.open, (open) => {
  saving.value = false
  holderName.value = accountNo.value = ''
  if (!open) return
  method.value = props.account?.method ?? 'ALIPAY'
  holderName.value = ''
  accountNo.value = ''
  bankName.value = props.account?.bankName ?? ''
}, { immediate: true, flush: 'sync' })

const isBankCard = computed(() => method.value === 'BANK_CARD')

/** 去掉首尾空白后非空、不超过上限：与后端 PayoutAccount 同一口径。 */
function filled(value: string, max: number): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= max
}

const bankMissing = computed(() => isBankCard.value && !bankName.value.trim())

const ready = computed(() => filled(holderName.value, PAYOUT_HOLDER_NAME_MAX_LENGTH)
  && filled(accountNo.value, PAYOUT_ACCOUNT_NO_MAX_LENGTH)
  && (!isBankCard.value || filled(bankName.value, PAYOUT_BANK_NAME_MAX_LENGTH)))

function methodKey(value: PayoutMethod): string {
  return value.toLowerCase()
}

async function submit() {
  if (!ready.value || saving.value) return
  const request = requests.begin()
  if (!request.current()) return
  saving.value = true
  try {
    const saved = await savePayoutAccount({
      method: method.value,
      holderName: holderName.value.trim(),
      accountNo: accountNo.value.trim(),
      bankName: isBankCard.value ? bankName.value.trim() : null
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    // 完整账号不再留在表单里：保存之后这里只认打码后的样子
    holderName.value = ''
    accountNo.value = ''
    feedback.success(t(`${FORM}.saved`))
    emit('saved', saved)
  } catch (error) {
    // 后端的说法（账号格式不对之类）由全局错误钩子提示；表单内容留着好改
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="account ? t(`${FORM}.editTitle`) : t(`${FORM}.createTitle`)"
    icon="i-lucide-wallet"
    max-width="32rem"
    data-testid="merchant-payout-account-dialog"
    @close="emit('close')"
  >
    <form id="merchant-payout-account-form" data-testid="merchant-payout-account-form" class="ui-dialog-form" @submit.prevent="submit">
      <section class="flex flex-col gap-2">
        <span class="ui-dialog-field-label">{{ t(`${FORM}.method`) }}</span>
        <div role="radiogroup" :aria-label="t(`${FORM}.method`)" class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="option in METHODS"
            :key="option"
            :data-testid="`merchant-payout-account-method-${methodKey(option)}`"
            :class="[
              'flex cursor-pointer items-center gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2.5 transition-colors hover:bg-[var(--md-sys-color-surface-container-lowest)]',
              option === method
                ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container-lowest)]'
                : 'border-transparent bg-[var(--md-sys-color-surface-container-lowest)]/75'
            ]"
          >
            <md-radio
              name="merchant-payout-method"
              class="shrink-0"
              :aria-label="payoutMethodLabel(option, t)"
              :checked="option === method || undefined"
              @change="method = option"
            />
            <span class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ payoutMethodLabel(option, t) }}</span>
          </label>
        </div>
        <p data-testid="merchant-payout-account-method-hint" class="ui-dialog-field__hint m-0">
          {{ t(`${FORM}.methodHint.${methodKey(method)}`) }}
        </p>
      </section>

      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${FORM}.holderName.${methodKey(method)}`) }}</span>
        <label class="ui-dialog-field">
          <input
            v-model="holderName"
            type="text"
            required
            autocomplete="name"
            data-testid="merchant-payout-account-holder"
            :aria-label="t(`${FORM}.holderName.${methodKey(method)}`)"
            :placeholder="t(`${FORM}.holderName.${methodKey(method)}`)"
            :maxlength="PAYOUT_HOLDER_NAME_MAX_LENGTH"
            class="ui-dialog-field__input"
          >
        </label>
      </div>

      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${FORM}.accountNo.${methodKey(method)}`) }}</span>
        <label class="ui-dialog-field">
          <input
            v-model="accountNo"
            type="text"
            required
            autocomplete="off"
            data-testid="merchant-payout-account-no"
            :aria-label="t(`${FORM}.accountNo.${methodKey(method)}`)"
            :placeholder="t(`${FORM}.accountNo.${methodKey(method)}`)"
            :maxlength="PAYOUT_ACCOUNT_NO_MAX_LENGTH"
            class="ui-dialog-field__input"
          >
        </label>
      </div>

      <div v-if="isBankCard" class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${FORM}.bankName`) }}</span>
        <label class="ui-dialog-field">
          <input
            v-model="bankName"
            type="text"
            required
            data-testid="merchant-payout-account-bank"
            :placeholder="t(`${FORM}.bankName`)"
            :maxlength="PAYOUT_BANK_NAME_MAX_LENGTH"
            class="ui-dialog-field__input"
          >
        </label>
        <p v-if="bankMissing" data-testid="merchant-payout-account-bank-required" class="ui-dialog-field__hint m-0">
          {{ t(`${FORM}.bankRequired`) }}
        </p>
      </div>

      <div class="space-y-1 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
        <p v-if="account" data-testid="merchant-payout-account-reenter" class="m-0">{{ t(`${FORM}.reenter`) }}</p>
        <p data-testid="merchant-payout-account-notice" class="m-0">{{ t(`${FORM}.notice`) }}</p>
      </div>
    </form>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">{{ t('common.cancel') }}</button>
      <button
        type="button"
        data-testid="merchant-payout-account-save"
        :disabled="!ready || saving"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ saving ? t(`${FORM}.saving`) : t(`${FORM}.save`) }}
      </button>
    </template>
  </ModalDialog>
</template>
