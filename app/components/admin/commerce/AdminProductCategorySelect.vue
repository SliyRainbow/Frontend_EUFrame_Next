<script setup lang="ts">
/**
 * 管理端商品分类选择器：列出「不分类」与全部可分配的启用分类层级（停用分类及上级已停用的子分类由 `productCategoryAdmin.ts` 过滤）。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { AdminProductCategory } from '../../../features/commerce/model/category'
import { assignableCategories } from '../../../features/commerce/model/productCategoryAdmin'

const props = defineProps<{
  /** 选中的分类 id；空串表示「不分类」。 */
  modelValue: string
  /** 后台分类接口的全量列表（含停用项），本组件自己挑出可选的。 */
  categories: readonly AdminProductCategory[]
  disabled?: boolean
  testId?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useI18n()

const options = computed(() => {
  const rows = assignableCategories(props.categories)
  const names = new Map(rows.map((row) => [row.id, row.displayName]))
  return rows.map((row) => ({
    id: row.id,
    child: row.depth > 0,
    name: row.displayName,
    display: row.depth > 0 && row.parentId !== null
      ? t('admin.products.category.path', { parent: names.get(row.parentId) ?? '', name: row.displayName })
      : row.displayName
  }))
})

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
</script>

<!-- Material Web selects use native named headline slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <md-outlined-select
    class="w-full"
    menu-positioning="fixed"
    :data-testid="testId"
    :label="t('admin.products.fields.category')"
    :value="modelValue"
    :disabled="disabled || undefined"
    @change="emit('update:modelValue', valueFromEvent($event))"
  >
    <md-select-option value="" :data-testid="testId ? `${testId}-none` : undefined">
      <div slot="headline">{{ t('admin.products.category.none') }}</div>
    </md-select-option>
    <md-select-option
      v-for="option in options"
      :key="option.id"
      :value="option.id"
      :display-text="option.display"
      :data-testid="testId ? `${testId}-option-${option.id}` : undefined"
    >
      <div slot="headline" :class="option.child ? 'pl-5' : 'font-medium'">{{ option.name }}</div>
    </md-select-option>
  </md-outlined-select>
</template>
