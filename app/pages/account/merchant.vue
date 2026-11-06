<script setup lang="ts">
/**
 * 商户入驻：提交申请、查看审核结果、撤回待审申请。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 *
 * 为什么入驻在账号中心而不是 /market 下：它是账号能力的开通，
 * 与钱包、成长值同级；开通之后的经营入口才属于商户后台。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import { useMerchantApplication } from '../../composables/commerce/useMerchantApplication'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { SHOP_NAME_MAX_LENGTH, INTENDED_PRODUCTS_MAX_LENGTH } from '../../features/commerce/model/merchant-application'

definePageMeta({
  middleware: 'auth'
})

const { t } = useI18n()
const merchant = useMerchantApplication()
// 已经是商户的人到这一页，需要的是「进商户中心」的入口，而不是再看一遍审核结论
const workspace = useMerchantWorkspace()

const shopName = ref('')
const intendedProducts = ref('')
const { sessionKey } = useAuthSession()
watch(sessionKey, () => { shopName.value = ''; intendedProducts.value = '' }, { flush: 'sync' })

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

const trimmedShopName = computed(() => shopName.value.trim())
const trimmedProducts = computed(() => intendedProducts.value.trim())
// 与后端 ShopProfile 的校验同口径：先裁空白再判空，粘贴带来的首尾空格不该算作已填写。
const formReady = computed(() => Boolean(trimmedShopName.value) && Boolean(trimmedProducts.value))

const statusKey = computed(() => {
  const status = merchant.status.value
  return status ? `account.merchant.status.${status.toLowerCase()}` : ''
})

/** 审核结论的语气：通过用主色，驳回用错误色，待审用中性色。 */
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
  void workspace.ensureLoaded()
})

useSeo({
  title: () => t('account.merchant.title'),
  description: () => t('account.merchant.description')
})
</script>

<template>
  <section data-testid="account-merchant-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('account.merchant.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.merchant.description') }}
      </p>
    </header>

    <!-- 首屏骨架：与站内其它账号页一致，取不到数据不显示空表单误导用户填写 -->
    <div v-if="merchant.failed.value" role="alert" class="space-y-3 text-sm">
      <p>{{ t('common.loadFailed') }}</p>
      <md-text-button data-testid="account-merchant-retry" @click="merchant.refresh">{{ t('common.retry') }}</md-text-button>
    </div>
    <div v-else-if="!merchant.loaded.value" data-testid="account-merchant-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="ef-shimmer h-56 w-full rounded-[var(--md-sys-shape-extra-large)]" />
    </div>

    <template v-else>
      <!-- 已经开店的人：这一页的作用就是把他送进商户中心 -->
      <div
        v-if="workspace.isMerchant.value"
        data-testid="account-merchant-workspace-entry"
        class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-primary-container)] p-6 text-[var(--md-sys-color-on-primary-container)]"
      >
        <div class="flex items-center gap-3">
          <MerchantAvatar :src="workspace.workspace.value?.avatarUrl" :name="workspace.workspace.value?.displayName" size="md" />
          <p class="text-base font-semibold">{{ workspace.workspace.value?.displayName }}</p>
        </div>
        <p class="text-sm leading-relaxed opacity-90">{{ t('account.merchant.workspaceHint') }}</p>
        <md-filled-button data-testid="account-merchant-enter-workspace" href="/merchant">
          {{ t('account.merchant.enterWorkspace') }}
        </md-filled-button>
      </div>

      <!-- 已有申请：显示结论 -->
      <div
        v-else-if="merchant.application.value"
        data-testid="account-merchant-status"
        class="rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)] p-6"
        :class="statusTone"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-base font-semibold">{{ t(statusKey) }}</span>
          <span class="text-sm opacity-80">{{ merchant.application.value.shopName }}</span>
        </div>
        <p v-if="merchant.application.value.reviewNote" class="mt-3 text-sm leading-relaxed">
          {{ t('account.merchant.reviewNote', { note: merchant.application.value.reviewNote }) }}
        </p>
        <p class="mt-3 text-sm leading-relaxed opacity-90">{{ t(`${statusKey}Hint`) }}</p>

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

      <!-- 可以（重新）提交时才渲染表单：审核中、已通过或已开店时给表单只会让人误交 -->
      <form
        v-if="merchant.canSubmit.value && !workspace.isMerchant.value"
        data-testid="account-merchant-form"
        class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
        @submit.prevent="handleSubmit"
      >
        <md-outlined-text-field
          class="w-full"
          data-testid="account-merchant-shop-name"
          :label="t('account.merchant.shopName')"
          :value="shopName"
          required
          :maxlength="SHOP_NAME_MAX_LENGTH"
          @input="shopName = valueFromEvent($event)"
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
          @input="intendedProducts = valueFromEvent($event)"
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
