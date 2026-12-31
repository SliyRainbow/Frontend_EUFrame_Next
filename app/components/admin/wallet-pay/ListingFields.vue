<script setup lang="ts" generic="T extends ListingForm">
/**
 * 系统商城后台上架表单的共用字段（装扮、内容通行证套餐）：名称与简介在上，标价、时长、上下架与排序在下；
 * 各自的字段（装扮的外观、套餐的分级）放进默认插槽，夹在两者之间。
 *
 * 只认整份表单：每改一项交回一份新的（保留调用方表单里的其余字段）。校验在 wallet-pay/model/listingForm，
 * 这里只按传进来的那一处错误标红。
 */
import { useI18n } from '#imports'
import {
  DESCRIPTION_MAX_LENGTH,
  MAX_DURATION_DAYS,
  MAX_PRICE_POINTS,
  NAME_MAX_LENGTH,
  type ListingForm
} from '../../../features/wallet-pay/model/listingForm'
import { selectedOf, textOf } from '../../../utils/controlValue'

const props = defineProps<{
  form: T
  /** 要亮出的那一处错误：点过保存之后才传，刚打开的空表单不该一片红 */
  problem: string | null
  /** data-testid 前缀，如 admin-decoration */
  testIdPrefix: string
  nameReadonly?: boolean
  /** 仅允许积分定价时隐藏余额价输入框，只保留必填的积分价 */
  pointsOnly?: boolean
}>()

const emit = defineEmits<{ 'update:form': [form: T] }>()

const { t } = useI18n()
const PREFIX = 'admin.systemShop'

function field<K extends keyof ListingForm>(key: K, value: ListingForm[K]) {
  emit('update:form', { ...props.form, [key]: value } as T)
}

function checkedOf(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}

function errorText(key: string, params: Record<string, unknown> = {}): string | undefined {
  return props.problem === key ? t(`${PREFIX}.errors.${key}`, params) : undefined
}
</script>

<template>
  <div class="ui-dialog-form">
    <div class="ui-dialog-field-group">
      <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.name`) }}</span>
      <label class="ui-dialog-field">
        <input
          type="text"
          :data-testid="`${testIdPrefix}-name`"
          :value="form.name"
          :readonly="nameReadonly || undefined"
          :maxlength="NAME_MAX_LENGTH"
          :placeholder="t(`${PREFIX}.form.name`)"
          :aria-invalid="problem === 'name' || undefined"
          class="ui-dialog-field__input"
          :aria-label="t(`${PREFIX}.form.name`)"
          @input="field('name', textOf($event))"
        >
      </label>
      <p v-if="problem === 'name'" class="ui-dialog-error">
        {{ errorText('name', { max: NAME_MAX_LENGTH }) }}
      </p>
    </div>

    <div class="ui-dialog-field-group">
      <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.description`) }}</span>
      <label class="ui-dialog-field ui-dialog-field--textarea">
        <textarea
          rows="2"
          :data-testid="`${testIdPrefix}-description`"
          :value="form.description"
          :maxlength="DESCRIPTION_MAX_LENGTH"
          :placeholder="t(`${PREFIX}.form.description`)"
          class="ui-dialog-field__input"
          :aria-label="t(`${PREFIX}.form.description`)"
          @input="field('description', textOf($event))"
        />
      </label>
    </div>

    <slot />

    <div :class="pointsOnly ? 'space-y-2' : 'grid gap-3 sm:grid-cols-2'">
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.pricePoints`) }}</span>
        <label class="ui-dialog-field">
          <input
            type="text"
            inputmode="numeric"
            :data-testid="`${testIdPrefix}-price-points`"
            :value="form.pricePoints"
            :placeholder="t(`${PREFIX}.form.pricePoints`)"
            :aria-invalid="problem === 'pricePoints' || (pointsOnly && problem === 'priceRequired') || undefined"
            class="ui-dialog-field__input"
            :aria-label="t(`${PREFIX}.form.pricePoints`)"
            @input="field('pricePoints', textOf($event))"
          >
        </label>
        <p v-if="problem === 'pricePoints'" class="ui-dialog-error">
          {{ errorText('pricePoints', { max: MAX_PRICE_POINTS }) }}
        </p>
      </div>
      <div v-if="!pointsOnly" class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.priceAmount`) }}</span>
        <label class="ui-dialog-field">
          <input
            type="text"
            inputmode="decimal"
            :data-testid="`${testIdPrefix}-price-amount`"
            :value="form.priceAmount"
            :placeholder="t(`${PREFIX}.form.priceAmount`)"
            :aria-invalid="problem === 'priceAmount' || undefined"
            class="ui-dialog-field__input"
            :aria-label="t(`${PREFIX}.form.priceAmount`)"
            @input="field('priceAmount', textOf($event))"
          >
        </label>
        <p v-if="problem === 'priceAmount'" class="ui-dialog-error">
          {{ errorText('priceAmount') }}
        </p>
      </div>
    </div>
    <p
      :data-testid="`${testIdPrefix}-price-hint`"
      class="ui-dialog-field__hint m-0 leading-relaxed"
      :class="problem === 'priceRequired' ? '!text-[var(--md-sys-color-error)]' : ''"
    >
      {{ pointsOnly ? t(`${PREFIX}.form.priceHintPointsOnly`, { max: MAX_PRICE_POINTS }) : t(`${PREFIX}.form.priceHint`) }}
    </p>

    <slot name="duration">
      <div class="grid items-center gap-3 sm:grid-cols-2">
        <label class="flex items-center gap-2 px-0.5 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox
            :data-testid="`${testIdPrefix}-permanent`"
            :checked="form.permanent || undefined"
            @change="field('permanent', checkedOf($event))"
          />
          {{ t(`${PREFIX}.form.permanent`) }}
        </label>
        <div v-if="!form.permanent" class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.durationDays`) }}</span>
          <label class="ui-dialog-field">
            <input
              type="text"
              inputmode="numeric"
              :data-testid="`${testIdPrefix}-duration`"
              :value="form.durationDays"
              :placeholder="t(`${PREFIX}.form.durationDays`)"
              :aria-invalid="problem === 'duration' || undefined"
              class="ui-dialog-field__input"
              :aria-label="t(`${PREFIX}.form.durationDays`)"
              @input="field('durationDays', textOf($event))"
            >
          </label>
          <p v-if="problem === 'duration'" class="ui-dialog-error">
            {{ errorText('duration', { max: MAX_DURATION_DAYS }) }}
          </p>
        </div>
      </div>
    </slot>

    <div class="grid items-center gap-3 sm:grid-cols-2">
      <label class="flex items-center gap-2 px-0.5 text-sm text-[var(--md-sys-color-on-surface)]">
        <md-switch
          :data-testid="`${testIdPrefix}-listed`"
          :selected="form.listed || undefined"
          @change="field('listed', selectedOf($event))"
        />
        {{ t(`${PREFIX}.form.listed`) }}
      </label>
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${PREFIX}.form.sortOrder`) }}</span>
        <label class="ui-dialog-field">
          <input
            type="text"
            inputmode="numeric"
            :data-testid="`${testIdPrefix}-sort-order`"
            :value="form.sortOrder"
            :placeholder="t(`${PREFIX}.form.sortOrder`)"
            :aria-invalid="problem === 'sortOrder' || undefined"
            class="ui-dialog-field__input"
            :aria-label="t(`${PREFIX}.form.sortOrder`)"
            @input="field('sortOrder', textOf($event))"
          >
        </label>
        <p v-if="problem === 'sortOrder'" class="ui-dialog-error">
          {{ errorText('sortOrder') }}
        </p>
      </div>
    </div>
  </div>
</template>
