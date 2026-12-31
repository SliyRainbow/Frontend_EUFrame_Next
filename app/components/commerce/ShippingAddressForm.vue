<script setup lang="ts">
/**
 * 收货地址表单字段：地址簿弹窗与确认订单弹窗内联新增地址共用。
 *
 * 复用 shippingAddress.ts 中的字段长度上限与校验规则；提交动作由外层弹窗决定。
 */
import { useI18n } from '#imports'
import {
  ADDRESS_DETAIL_MAX_LENGTH,
  POSTAL_CODE_MAX_LENGTH,
  RECEIVER_NAME_MAX_LENGTH,
  RECEIVER_PHONE_MAX_LENGTH,
  REGION_MAX_LENGTH,
  type ShippingAddressInput
} from '../../features/commerce/model/shippingAddress'
import { textOf } from '../../utils/controlValue'

const props = withDefaults(defineProps<{
  modelValue: ShippingAddressInput
  formId?: string
  idPrefix?: string
  testIdPrefix?: string
  disabled?: boolean
}>(), {
  formId: 'shipping-address-form',
  idPrefix: 'addr',
  testIdPrefix: 'account-address',
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: ShippingAddressInput]
  'submit': []
}>()

const { t } = useI18n()

function update<K extends keyof ShippingAddressInput>(key: K, value: ShippingAddressInput[K]) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
</script>

<template>
  <form :id="formId" class="space-y-3.5" @submit.prevent="emit('submit')">
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" :for="`${idPrefix}-receiver-name`">
          {{ t('account.addresses.receiverName') }}
        </label>
        <div class="ui-dialog-field ui-dialog-field--with-icon">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-user" class="size-4.5" /></span>
          <input
            :id="`${idPrefix}-receiver-name`"
            :data-testid="`${testIdPrefix}-receiver-name`"
            type="text"
            autocomplete="name"
            required
            :disabled="disabled"
            :maxlength="RECEIVER_NAME_MAX_LENGTH"
            :placeholder="t('account.addresses.receiverName')"
            :value="modelValue.receiverName"
            class="ui-dialog-field__input"
            @input="update('receiverName', textOf($event))"
          >
        </div>
      </div>

      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" :for="`${idPrefix}-receiver-phone`">
          {{ t('account.addresses.receiverPhone') }}
        </label>
        <div class="ui-dialog-field ui-dialog-field--with-icon">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-phone" class="size-4.5" /></span>
          <input
            :id="`${idPrefix}-receiver-phone`"
            :data-testid="`${testIdPrefix}-receiver-phone`"
            type="tel"
            autocomplete="tel"
            required
            :disabled="disabled"
            :maxlength="RECEIVER_PHONE_MAX_LENGTH"
            :placeholder="t('account.addresses.receiverPhone')"
            :value="modelValue.receiverPhone"
            class="ui-dialog-field__input tabular-nums"
            @input="update('receiverPhone', textOf($event))"
          >
        </div>
      </div>
    </div>

    <!-- 省/市/区分三项采集：拆开存才能按省统计、对接快递面单；区级可空（直辖市只有两级） -->
    <div class="grid gap-3 sm:grid-cols-3">
      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" :for="`${idPrefix}-province`">{{ t('account.addresses.province') }}</label>
        <div class="ui-dialog-field">
          <input
            :id="`${idPrefix}-province`"
            :data-testid="`${testIdPrefix}-province`"
            type="text"
            autocomplete="address-level1"
            required
            :disabled="disabled"
            :maxlength="REGION_MAX_LENGTH"
            :placeholder="t('account.addresses.province')"
            :value="modelValue.province"
            class="ui-dialog-field__input"
            @input="update('province', textOf($event))"
          >
        </div>
      </div>

      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" :for="`${idPrefix}-city`">{{ t('account.addresses.city') }}</label>
        <div class="ui-dialog-field">
          <input
            :id="`${idPrefix}-city`"
            :data-testid="`${testIdPrefix}-city`"
            type="text"
            autocomplete="address-level2"
            required
            :disabled="disabled"
            :maxlength="REGION_MAX_LENGTH"
            :placeholder="t('account.addresses.city')"
            :value="modelValue.city"
            class="ui-dialog-field__input"
            @input="update('city', textOf($event))"
          >
        </div>
      </div>

      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" :for="`${idPrefix}-district`">{{ t('account.addresses.district') }}</label>
        <div class="ui-dialog-field">
          <input
            :id="`${idPrefix}-district`"
            :data-testid="`${testIdPrefix}-district`"
            type="text"
            autocomplete="address-level3"
            :disabled="disabled"
            :maxlength="REGION_MAX_LENGTH"
            :placeholder="t('account.addresses.district')"
            :value="modelValue.district ?? ''"
            class="ui-dialog-field__input"
            @input="update('district', textOf($event))"
          >
        </div>
      </div>
    </div>

    <div class="ui-dialog-field-group">
      <label class="ui-dialog-field-label" :for="`${idPrefix}-detail`">{{ t('account.addresses.detail') }}</label>
      <div class="ui-dialog-field ui-dialog-field--textarea">
        <textarea
          :id="`${idPrefix}-detail`"
          :data-testid="`${testIdPrefix}-detail`"
          rows="2"
          autocomplete="street-address"
          required
          :disabled="disabled"
          :maxlength="ADDRESS_DETAIL_MAX_LENGTH"
          :placeholder="t('account.addresses.detail')"
          :value="modelValue.detail"
          class="ui-dialog-field__input"
          @input="update('detail', textOf($event))"
        />
      </div>
    </div>

    <div class="ui-dialog-field-group">
      <label class="ui-dialog-field-label" :for="`${idPrefix}-postal-code`">{{ t('account.addresses.postalCode') }}</label>
      <div class="ui-dialog-field ui-dialog-field--with-icon">
        <span class="ui-dialog-field__icon"><UIcon name="i-lucide-mailbox" class="size-4.5" /></span>
        <input
          :id="`${idPrefix}-postal-code`"
          :data-testid="`${testIdPrefix}-postal-code`"
          type="text"
          inputmode="numeric"
          autocomplete="postal-code"
          :disabled="disabled"
          :maxlength="POSTAL_CODE_MAX_LENGTH"
          :placeholder="t('account.addresses.postalCode')"
          :value="modelValue.postalCode ?? ''"
          class="ui-dialog-field__input tabular-nums"
          @input="update('postalCode', textOf($event))"
        >
      </div>
    </div>

    <label class="flex cursor-pointer items-center gap-2.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)]">
      <md-checkbox
        :data-testid="`${testIdPrefix}-make-default`"
        :checked="modelValue.makeDefault || undefined"
        :disabled="disabled || undefined"
        @change="update('makeDefault', ($event.target as HTMLInputElement).checked)"
      />
      <span>{{ t('account.addresses.setAsDefault') }}</span>
    </label>
  </form>
</template>
