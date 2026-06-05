<script setup lang="ts" generic="TRow extends Record<string, unknown>">
/**
 * 通用数据表。
 *
 * 设计目标：
 *   - 列定义 + 行数据由父组件给，单元格走具名 slot `cell-{key}`，留出最大化定制空间；
 *   - 不内置排序 / 复选——admin 场景里这些都按页面单独要求实现，避免抽象过早；
 *   - empty / loading 状态内置；分页另起 [Pagination.vue](./Pagination.vue) 单独承担。
 *
 * 列定义类型故意宽松（key 是字符串）：让父组件可以传"非 row 字段"的列（如 actions）。
 */
import type { Slot } from 'vue'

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
  <div class="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <table class="w-full text-sm">
      <thead class="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :style="col.width ? { width: col.width } : undefined"
            :class="[
              'h-11 px-4 font-semibold',
              alignClass[col.align ?? 'left']
            ]"
          >
            <slot :name="`header-${col.key}`" :column="col">{{ col.label }}</slot>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td :colspan="columns.length" class="h-24 text-center text-slate-400">
            <slot name="loading">{{ emptyText }}</slot>
          </td>
        </tr>
        <tr v-else-if="!rows.length">
          <td :colspan="columns.length" class="h-24 text-center text-slate-400">
            <slot name="empty">{{ emptyText }}</slot>
          </td>
        </tr>
        <tr
          v-for="(row, idx) in rows"
          v-else
          :key="resolveKey(row, idx)"
          class="border-t border-slate-100 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              'h-12 px-4 text-slate-700 dark:text-slate-200',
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
