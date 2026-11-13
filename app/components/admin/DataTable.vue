<script setup lang="ts" generic="TRow extends Record<string, unknown>">
/**
 * 通用数据表。
 *
 * 外观是全站管理端唯一一套：surface 底 + outline-variant 描边、表头用
 * surface-container-low、行高 48px 起（由单元格内容顶高）、hover 提亮。
 * 原先内容审核页在页面里用 :deep() 覆盖了一整套自己的表格样式，
 * 结果同一个后台两张表长得不一样——那套覆盖已并入这里，页面不要再各自改。
 */
import type { Slot } from 'vue'
import { useI18n } from '#imports'
import EmptyState from '../ui/EmptyState.vue'

export interface AdminTableColumn {
  key: string
  /** 表头文案，已 i18n 后的字符串 */
  label: string
  /** 文本对齐 */
  align?: 'left' | 'center' | 'right'
  /** 列宽 css 值，例如 '8rem'、'15%' */
  width?: string
}

interface Props {
  columns: AdminTableColumn[]
  rows: TRow[]
  loading?: boolean
  emptyText: string
  /** 行 key getter；省略时退回到 row.id 或下标。 */
  rowKey?: (row: TRow, index: number) => string | number
}

const props = defineProps<Props>()

defineSlots<Record<string, Slot>>()

const { t } = useI18n()

function resolveKey(row: TRow, idx: number): string | number {
  if (props.rowKey) return props.rowKey(row, idx)
  const id = (row as { id?: string | number }).id
  return id != null ? id : idx
}

const alignClass: Record<NonNullable<AdminTableColumn['align']>, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right'
}
</script>

<template>
  <div :aria-busy="loading || undefined" class="min-w-0 max-w-full overflow-x-auto rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]">
    <table class="w-full text-sm">
      <thead class="bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)]">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :style="col.width ? { width: col.width } : undefined"
            :class="[
              'h-12 px-4 text-xs font-semibold tracking-wide',
              alignClass[col.align ?? 'left']
            ]"
          >
            <slot :name="`header-${col.key}`" :column="col">{{ col.label }}</slot>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading && !rows.length">
          <td :colspan="columns.length" class="h-24 text-center text-[var(--md-sys-color-on-surface-variant)]">
            <slot name="loading">
              <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
            </slot>
          </td>
        </tr>
        <tr v-else-if="!rows.length">
          <td :colspan="columns.length" class="h-24 text-center text-[var(--md-sys-color-on-surface-variant)]">
            <slot name="empty"><EmptyState compact :message="emptyText" /></slot>
          </td>
        </tr>
        <tr
          v-for="(row, idx) in rows"
          v-else
          :key="resolveKey(row, idx)"
          class="ui-table__row border-t border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-low)]"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              'h-12 px-4 text-[var(--md-sys-color-on-surface)]',
              alignClass[col.align ?? 'left']
            ]"
          >
            <slot
              :name="`cell-${col.key}`"
              :row="row"
              :column="col"
              :index="idx"
            >
              {{ (row as Record<string, unknown>)[col.key] ?? '' }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.ui-table__row { transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
@media (prefers-reduced-motion: reduce) {
  .ui-table__row { transition: none; }
}
</style>
