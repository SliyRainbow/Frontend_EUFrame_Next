<script setup lang="ts" generic="T extends ListingForm">
/**
 * 系统商城后台上架表单的共用字段（装扮、内容通行证套餐）：名称与简介在上，标价、时长、上下架与排序在下；
 * 各自的字段（装扮的外观、套餐的分级）放进默认插槽，夹在两者之间。
 *
 * 只认整份表单：每改一项交回一份新的（保留调用方表单里的其余字段）。校验在 system-shop/model/listing-form，
 * 这里只按传进来的那一处错误标红。
 */
import { useI18n } from '#imports'
import {
  DESCRIPTION_MAX_LENGTH,
  MAX_DURATION_DAYS,
  MAX_PRICE_POINTS,
  NAME_MAX_LENGTH,
  type ListingForm
} from '../../../features/system-shop/model/listing-form'

const props = defineProps<{
  form: T
  /** 要亮出的那一处错误：点过保存之后才传，刚打开的空表单不该一片红 */
  problem: string | null
  /** data-testid 前缀，如 admin-decoration */
  testIdPrefix: string
  nameReadonly?: boolean
}>()

const emit = defineEmits<{ 'update:form': [form: T] }>()

const { t } = useI18n()
const PREFIX = 'admin.systemShop'

function field<K extends keyof ListingForm>(key: K, value: ListingForm[K]) {
  emit('update:form', { ...props.form, [key]: value } as T)
}

function textOf(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function checkedOf(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}

/** md-switch 的开关状态在 selected 上，不在 checked 上。 */
function selectedOf(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected ?? false
}

function errorText(key: string, params: Record<string, unknown> = {}): string | undefined {
  return props.problem === key ? t(`${PREFIX}.errors.${key}`, params) : undefined
}
</script>

<template>
  <div class="space-y-4">
    <md-outlined-text-field
      class="w-full"
      :data-testid="`${testIdPrefix}-name`"
      :label="t(`${PREFIX}.form.name`)"
      :value="form.name"
      :readonly="nameReadonly || undefined"
      :maxlength="NAME_MAX_LENGTH"
      :error="problem === 'name' || undefined"
      :error-text="errorText('name', { max: NAME_MAX_LENGTH })"
      @input="field('name', textOf($event))"
    />
    <md-outlined-text-field
      class="w-full"
      type="textarea"
      rows="2"
      :data-testid="`${testIdPrefix}-description`"
      :label="t(`${PREFIX}.form.description`)"
      :value="form.description"
      :maxlength="DESCRIPTION_MAX_LENGTH"
      @input="field('description', textOf($event))"
    />

    <slot />

    <div class="grid gap-4 sm:grid-cols-2">
      <md-outlined-text-field
        :data-testid="`${testIdPrefix}-price-points`"
        :label="t(`${PREFIX}.form.pricePoints`)"
        inputmode="numeric"
        :value="form.pricePoints"
        :error="problem === 'pricePoints' || undefined"
        :error-text="errorText('pricePoints', { max: MAX_PRICE_POINTS })"
        @input="field('pricePoints', textOf($event))"
      />
      <md-outlined-text-field
        :data-testid="`${testIdPrefix}-price-amount`"
        :label="t(`${PREFIX}.form.priceAmount`)"
        inputmode="decimal"
        :value="form.priceAmount"
        :error="problem === 'priceAmount' || undefined"
        :error-text="errorText('priceAmount')"
        @input="field('priceAmount', textOf($event))"
      />
    </div>
    <p
      :data-testid="`${testIdPrefix}-price-hint`"
      class="text-xs leading-relaxed"
      :class="problem === 'priceRequired' ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
    >
      {{ t(`${PREFIX}.form.priceHint`) }}
    </p>

    <slot name="duration">
    <div class="grid items-center gap-4 sm:grid-cols-2">
      <label class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
        <md-checkbox
          :data-testid="`${testIdPrefix}-permanent`"
          :checked="form.permanent || undefined"
          @change="field('permanent', checkedOf($event))"
        />
        {{ t(`${PREFIX}.form.permanent`) }}
      </label>
      <md-outlined-text-field
        v-if="!form.permanent"
        :data-testid="`${testIdPrefix}-duration`"
        :label="t(`${PREFIX}.form.durationDays`)"
        inputmode="numeric"
        :value="form.durationDays"
        :error="problem === 'duration' || undefined"
        :error-text="errorText('duration', { max: MAX_DURATION_DAYS })"
        @input="field('durationDays', textOf($event))"
      />
    </div>

    </slot>
    <div class="grid items-center gap-4 sm:grid-cols-2">
      <label class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
        <md-switch
          :data-testid="`${testIdPrefix}-listed`"
          :selected="form.listed || undefined"
          @change="field('listed', selectedOf($event))"
        />
        {{ t(`${PREFIX}.form.listed`) }}
      </label>
      <md-outlined-text-field
        :data-testid="`${testIdPrefix}-sort-order`"
        :label="t(`${PREFIX}.form.sortOrder`)"
        inputmode="numeric"
        :value="form.sortOrder"
        :error="problem === 'sortOrder' || undefined"
        :error-text="errorText('sortOrder')"
        @input="field('sortOrder', textOf($event))"
      />
    </div>
  </div>
</template>
