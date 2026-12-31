<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 商户平台 · 店铺设置：改店名、简介与店铺头像，运费，以及退货地址。
 *
 * 能进后台的只有店主本人；店铺不能经营（被暂停或关闭）时不给资料表单（后端同样拒绝），只留只读概览与提示。
 * 退货地址属于「履约」：被暂停的店仍要处理售后，照样能改；关闭的店只读（看工作台的 canFulfilOrders）。
 * 抽成分级与店铺状态是平台的事，不在这里——把它们摆出来只会让店主以为自己能改。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import StatusBadge, { type StatusTone } from '../../components/ui/StatusBadge.vue'
import PageHeader from '../../components/ui/PageHeader.vue'
import UnsavedChangesGuard from '../../components/ui/UnsavedChangesGuard.vue'
import ShopAvatarField from '../../components/commerce/ShopAvatarField.vue'
import MerchantReturnAddressForm from '../../components/merchant/MerchantReturnAddressForm.vue'
import MerchantShippingForm from '../../components/merchant/MerchantShippingForm.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import {
  SHOP_DISPLAY_NAME_MAX_LENGTH,
  SHOP_SUMMARY_MAX_LENGTH
} from '../../features/commerce/model/merchantWorkspace'
import { textOf } from '../../utils/controlValue'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const feedback = useFeedback()
const merchant = useMerchantWorkspace()
const { profile } = useCurrentUserProfile()

const form = ref({ displayName: '', summary: '', logoUrl: '' })
const shippingDirty = ref(false)
const returnAddressDirty = ref(false)

/**
 * 没设店铺头像时买家看到的是店主的个人头像。能编辑这张表单的只有店主本人，
 * 所以「恢复默认」后的预览就是当前登录者自己的头像。
 */
const ownerAvatar = computed(() => profile.value?.avatar || null)
const avatarUnsaved = computed(() => form.value.logoUrl !== (merchant.workspace.value?.logoUrl ?? ''))
const profileDirty = computed(() => {
  const workspace = merchant.workspace.value
  if (!workspace || merchant.suspended.value) return false
  return form.value.displayName !== (workspace.displayName ?? '')
    || form.value.summary !== (workspace.summary ?? '')
    || form.value.logoUrl !== (workspace.logoUrl ?? '')
})
const hasUnsavedChanges = computed(() =>
  (profileDirty.value && !merchant.saving.value) || shippingDirty.value || returnAddressDirty.value
)

// 与后端 Merchant 的不变量同口径：裁掉空白再判空，粘贴带来的首尾空格不算已填写
const formReady = computed(() => Boolean(form.value.displayName.trim()))

function shopStatusTone(status: string | undefined): StatusTone {
  if (status === 'ACTIVE') return 'success'
  if (status === 'SUSPENDED') return 'warning'
  return 'neutral'
}

/** 载入完成（或保存后）把服务端的值灌进表单，而不是在模板里双向绑 workspace。 */
watch(() => merchant.workspace.value, (workspace) => {
  if (!workspace) {
    shippingDirty.value = false
    returnAddressDirty.value = false
  }
  form.value = {
    displayName: workspace?.displayName ?? '',
    summary: workspace?.summary ?? '',
    logoUrl: workspace?.logoUrl ?? ''
  }
}, { immediate: true, flush: 'sync' })

async function handleSubmit() {
  if (!formReady.value) return
  try {
    const saved = await merchant.saveProfile({
      displayName: form.value.displayName.trim(),
      // 空串与「没填」在后端是同一件事（会被归一成 null），这里统一送 null 更直白
      summary: form.value.summary.trim() || null,
      logoUrl: form.value.logoUrl || null
    })
    if (saved) feedback.success(t('merchant.settings.saved'))
  } catch { /* Current request errors are reported by the HTTP feedback hook. */ }
}

onMounted(() => { void merchant.ensureLoaded() })

useSeo({ title: () => t('merchant.settings.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-settings-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-store"
      :title="t('merchant.settings.title')"
      :description="t('merchant.settings.description')"
    />

    <MerchantSuspendedNotice />

    <div v-if="merchant.pending.value && !merchant.loaded.value" data-testid="merchant-settings-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-14 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-40 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <LoadErrorState v-else-if="!merchant.loaded.value" :pending="merchant.pending.value" :message="t('common.loadFailed')" retry-test-id="merchant-settings-retry" @retry="merchant.refresh" />

    <template v-else-if="merchant.workspace.value">
      <!-- 只读概览：分级与状态由平台决定，摆在这里是为了让店主知道，而不是让他改 -->
      <dl
        data-testid="merchant-settings-overview"
        class="grid gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 text-sm sm:grid-cols-2"
      >
        <div class="space-y-1">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.settings.status') }}
          </dt>
          <dd class="text-[var(--md-sys-color-on-surface)]">
            <StatusBadge
              :tone="shopStatusTone(merchant.workspace.value?.status)"
              :label="t(`merchant.settings.statusValue.${(merchant.workspace.value?.status ?? 'ACTIVE').toLowerCase()}`)"
            />
          </dd>
        </div>
        <div class="space-y-1">
          <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.settings.tier') }}
          </dt>
          <dd class="text-[var(--md-sys-color-on-surface)]">
            <span class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              {{ merchant.workspace.value?.tierCode }}
            </span>
          </dd>
        </div>
      </dl>

      <form
        v-if="!merchant.suspended.value"
        data-testid="merchant-settings-form"
        class="space-y-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-6"
        @submit.prevent="handleSubmit"
      >
        <ShopAvatarField
          v-model="form.logoUrl"
          :fallback-url="ownerAvatar"
          :shop-name="form.displayName"
          :unsaved="avatarUnsaved"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-settings-display-name"
          :label="t('merchant.settings.displayName')"
          :value="form.displayName"
          required
          :maxlength="SHOP_DISPLAY_NAME_MAX_LENGTH"
          @input="form.displayName = textOf($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-settings-summary"
          type="textarea"
          :rows="3"
          :label="t('merchant.settings.summary')"
          :value="form.summary"
          :maxlength="SHOP_SUMMARY_MAX_LENGTH"
          @input="form.summary = textOf($event)"
        />
        <md-filled-button
          data-testid="merchant-settings-submit"
          type="submit"
          :disabled="!formReady || merchant.saving.value || undefined"
        >
          {{ merchant.saving.value ? t('merchant.settings.saving') : t('common.save') }}
        </md-filled-button>
      </form>

      <!-- 运费是卖价的一部分：与改商品同一规则，暂停、关闭的店都只读 -->
      <MerchantShippingForm :readonly="merchant.suspended.value" @dirty-change="shippingDirty = $event" />

      <MerchantReturnAddressForm :readonly="!merchant.canFulfilOrders.value" @dirty-change="returnAddressDirty = $event" />
    </template>

    <UnsavedChangesGuard :dirty="hasUnsavedChanges" />
  </section>
</template>
