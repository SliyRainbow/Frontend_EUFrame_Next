<script setup lang="ts">
/**
 * 商户入驻：提交申请、查看审核结果、撤回待审申请，或展示已核准商户的入驻凭证档案。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 * 已入驻成功的商户在本页查看自己的登记资料（如同证件照与核准信息），日常经营入口统一放在侧栏用户菜单。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { useMerchantApplication } from '../../composables/commerce/useMerchantApplication'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { SHOP_NAME_MAX_LENGTH, INTENDED_PRODUCTS_MAX_LENGTH } from '../../features/commerce/model/merchantApplication'
import { formatBusinessDate } from '../../utils/dateTime'
import { textOf } from '../../utils/controlValue'
import { resolveErrorMessage } from '../../utils/errorMessage'

definePageMeta({
  middleware: 'auth'
})

const { t, locale } = useI18n()
const merchant = useMerchantApplication()
const workspace = useMerchantWorkspace()
const { currentUser, sessionKey } = useAuthSession()

const shopName = ref('')
const intendedProducts = ref('')
watch(sessionKey, () => { shopName.value = ''; intendedProducts.value = '' }, { flush: 'sync' })

const trimmedShopName = computed(() => shopName.value.trim())
const trimmedProducts = computed(() => intendedProducts.value.trim())
const formReady = computed(() => Boolean(trimmedShopName.value) && Boolean(trimmedProducts.value))

const statusKey = computed(() => {
  const status = merchant.status.value
  return status ? `account.merchant.status.${status.toLowerCase()}` : ''
})

const statusTone = computed(() => {
  switch (merchant.status.value) {
    case 'APPROVED':
      return 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
    case 'REJECTED':
      return 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
    default:
      return 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]'
  }
})

const shopStatusTone = computed(() => {
  switch (workspace.workspace.value?.status) {
    case 'ACTIVE':
      return 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
    case 'SUSPENDED':
      return 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
    default:
      return 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
  }
})

const shopStatusLabel = computed(() => {
  const current = workspace.workspace.value?.status ?? 'ACTIVE'
  return t(`account.merchant.credential.shopStatus.${current}`)
})

const shopPrivilegeLabel = computed(() => {
  const shop = workspace.workspace.value
  if (!shop) return ''
  if (shop.active) return t('account.merchant.credential.privilege.full')
  if (shop.canFulfilOrders) return t('account.merchant.credential.privilege.fulfilOnly')
  return t('account.merchant.credential.privilege.closed')
})

const approvedDateLabel = computed(() => {
  const iso = merchant.application.value?.reviewedAt
  return formatBusinessDate(iso, locale.value, '')
})

const ownerDisplay = computed(() => {
  const name = currentUser.value?.nickname || currentUser.value?.username || '—'
  const uid = currentUser.value?.id
  return uid ? `${name} · UID ${uid}` : name
})

async function handleSubmit() {
  if (!formReady.value) return
  try {
    if (await merchant.submit({ shopName: trimmedShopName.value, intendedProducts: trimmedProducts.value })) {
      shopName.value = ''
      intendedProducts.value = ''
    }
  } catch { /* The HTTP feedback hook reports the current failure. */ }
}

async function handleWithdraw() {
  try { await merchant.withdraw() } catch { /* Keep the current application available for retry. */ }
}

onMounted(() => {
  void merchant.refresh()
  void workspace.refresh()
})

useSeo({
  title: () => t('account.merchant.title'),
  description: () => t('account.merchant.description')
})
</script>

<template>
  <section data-testid="account-merchant-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="space-y-1">
      <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('account.merchant.title') }}
      </h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ workspace.isMerchant.value ? t('account.merchant.credential.subtitle') : t('account.merchant.description') }}
      </p>
    </header>

    <LoadErrorState
      v-if="merchant.failed.value && !workspace.isMerchant.value"
      data-testid="account-merchant-error"
      retry-test-id="account-merchant-retry"
      :pending="merchant.loading.value"
      :message="resolveErrorMessage(merchant.error.value, t, 'common.loadFailed')"
      @retry="merchant.refresh"
    />
    <div v-else-if="!merchant.loaded.value && !workspace.loaded.value" data-testid="account-merchant-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-56 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <template v-else>
      <!-- 已入驻商户：展示证件照式的店铺核准登记资料卡，不提供跳转按钮 -->
      <article
        v-if="workspace.isMerchant.value && workspace.workspace.value"
        data-testid="account-merchant-credential"
        class="ef-account-subcard relative overflow-hidden p-5 sm:p-6 text-[var(--md-sys-color-on-surface)]"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)] pb-4">
          <div class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-primary)]">
            <UIcon name="i-lucide-badge-check" class="size-5 shrink-0" />
            <span>{{ t('account.merchant.credential.badge') }}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.merchant.credential.serialNoLabel') }} <span class="font-mono tabular-nums">#{{ workspace.workspace.value.merchantId }}</span>
            </span>
            <span :class="['inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', shopStatusTone]">
              {{ shopStatusLabel }}
            </span>
          </div>
        </div>

        <div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
          <div class="flex shrink-0 flex-col items-center gap-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4 sm:w-36">
            <MerchantAvatar
              :src="workspace.workspace.value.avatarUrl"
              :name="workspace.workspace.value.displayName"
              size="lg"
            />
            <span class="text-center text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.merchant.credential.avatarLabel') }}
            </span>
          </div>

          <dl class="grid min-w-0 flex-1 gap-x-6 gap-y-3.5 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.shopName') }}
              </dt>
              <dd class="mt-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ workspace.workspace.value.displayName }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.owner') }}
              </dt>
              <dd class="mt-0.5 font-medium text-[var(--md-sys-color-on-surface)]">
                {{ ownerDisplay }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.tier') }}
              </dt>
              <dd class="mt-0.5 font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                {{ workspace.workspace.value.tierCode }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.privilege') }}
              </dt>
              <dd class="mt-0.5 text-[var(--md-sys-color-on-surface)]">
                {{ shopPrivilegeLabel }}
              </dd>
            </div>
            <div v-if="approvedDateLabel">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.approvedAt') }}
              </dt>
              <dd class="mt-0.5 tabular-nums text-[var(--md-sys-color-on-surface)]">
                {{ approvedDateLabel }}
              </dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.summary') }}
              </dt>
              <dd class="mt-0.5 leading-relaxed text-[var(--md-sys-color-on-surface)]">
                {{ workspace.workspace.value.summary || t('account.merchant.credential.emptySummary') }}
              </dd>
            </div>
            <div v-if="merchant.application.value?.intendedProducts" class="sm:col-span-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.merchant.credential.fields.scope') }}
              </dt>
              <dd class="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {{ merchant.application.value.intendedProducts }}
              </dd>
            </div>
          </dl>
        </div>

        <p class="mt-5 border-t border-[var(--md-sys-color-outline-variant)] pt-3.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.merchant.credential.menuHint') }}
        </p>
      </article>

      <!-- 已有申请：显示结论 -->
      <div
        v-else-if="merchant.application.value"
        data-testid="account-merchant-status"
        class="rounded-[var(--md-sys-shape-extra-large)] p-6"
        :class="statusTone"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-base font-semibold">{{ t(statusKey) }}</span>
          <span class="text-sm opacity-80">{{ merchant.application.value.shopName }}</span>
        </div>
        <p v-if="merchant.application.value.reviewNote" class="mt-3 text-sm leading-relaxed">
          {{ t('account.merchant.reviewNote', { note: merchant.application.value.reviewNote }) }}
        </p>
        <p class="mt-3 text-sm leading-relaxed opacity-90">
          {{ t(`${statusKey}Hint`) }}
        </p>

        <md-outlined-button
          v-if="merchant.status.value === 'PENDING'"
          data-testid="account-merchant-withdraw"
          class="mt-4"
          :disabled="merchant.withdrawing.value || undefined"
          @click="handleWithdraw"
        >
          {{ merchant.withdrawing.value ? t('account.merchant.withdrawing') : t('account.merchant.withdraw') }}
        </md-outlined-button>
      </div>

      <!-- 可以（重新）提交时才渲染表单 -->
      <form
        v-if="merchant.canSubmit.value && !workspace.isMerchant.value"
        data-testid="account-merchant-form"
        class="ef-account-subcard space-y-4 p-5 sm:p-6"
        @submit.prevent="handleSubmit"
      >
        <md-outlined-text-field
          class="w-full"
          data-testid="account-merchant-shop-name"
          :label="t('account.merchant.shopName')"
          :value="shopName"
          required
          :maxlength="SHOP_NAME_MAX_LENGTH"
          @input="shopName = textOf($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="account-merchant-intended-products"
          type="textarea"
          :rows="4"
          :label="t('account.merchant.intendedProducts')"
          :value="intendedProducts"
          required
          :maxlength="INTENDED_PRODUCTS_MAX_LENGTH"
          @input="intendedProducts = textOf($event)"
        />
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.merchant.formHint') }}
        </p>
        <md-filled-button
          data-testid="account-merchant-submit"
          type="submit"
          :disabled="!formReady || merchant.submitting.value || undefined"
        >
          {{ merchant.submitting.value ? t('account.merchant.submitting') : t('account.merchant.submit') }}
        </md-filled-button>
      </form>
    </template>
  </section>
</template>
