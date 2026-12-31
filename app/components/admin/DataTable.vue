<script setup lang="ts" generic="TRow extends object">
/**
 * 管理后台统一数据表与移动端自适应卡片栈（MDUI 2 无边框色调层级）。
 *
 * - 桌面与平板（>= 768px）：紧凑无外框表格，`surface-container-low` 底色 + 柔和行分隔线；
 * - 手机视口（< 768px）：当列数 >= 4（或显式开启 `mobileCard`）时，通过纯 CSS Grid 将同一套 `<tr>/<td>`
 *   自适应折叠为单列色调卡片栈（首列为主标题区、中间列带 `data-label` 键值对照、末尾无表头/操作列沉底对齐），
 *   既彻底消除 1200px 横向滚屏，又保持单一 DOM 节点、SSR 零水合抖动且不破坏任何 `data-testid` 严格选择器。
 */
import { computed, type Slot } from 'vue'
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
  /** 已有行时翻页 / 筛选重拉状态：保留当前行并在表头下方显示加载条，避免闪白 */
  refreshing?: boolean
  emptyText: string
  /** 行 key getter；省略时退回到 row.id 或下标。 */
  rowKey?: (row: TRow, index: number) => string | number
  /** 手机端是否折叠为卡片栈；省略时在列数 >= 4 时自动启用。 */
  mobileCard?: boolean
  /** 表格标题（视觉隐藏，供屏幕阅读器识别） */
  caption?: string
  /** 表格无障碍名称（当未提供 caption 或 ariaLabelledby 时生效） */
  ariaLabel?: string
  /** 关联外部标题元素的 id */
  ariaLabelledby?: string
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  refreshing: false,
  rowKey: undefined,
  mobileCard: undefined,
  caption: undefined,
  ariaLabel: undefined,
  ariaLabelledby: undefined
})

defineSlots<Record<string, Slot>>()

const { t } = useI18n()

const stackOnMobile = computed(() => props.mobileCard ?? props.columns.length >= 4)
const captionText = computed(() => props.caption?.trim() || undefined)
const resolvedAriaLabelledby = computed(() => captionText.value ? undefined : (props.ariaLabelledby?.trim() || undefined))
const resolvedAriaLabel = computed(() => {
  if (captionText.value || resolvedAriaLabelledby.value) return undefined
  return props.ariaLabel?.trim() || t('admin.common.dataTable')
})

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

function colStyle(col: AdminTableColumn): Record<string, string> {
  if (!col.width) return { minWidth: '13.5rem' }
  if (col.width.endsWith('%')) return { width: col.width, minWidth: '11.5rem' }
  return { width: col.width, minWidth: col.width }
}

function isActionColumn(col: AdminTableColumn, colIdx: number): boolean {
  if (col.key === 'actions' || col.key === 'action') return true
  return colIdx === props.columns.length - 1 && (!col.label.trim() || col.align === 'right')
}

function readCellText(row: TRow, key: string): unknown {
  return (row as Record<string, unknown>)[key] ?? ''
}
</script>

<template>
  <div
    data-admin-table-host
    :data-mobile-stack="stackOnMobile ? 'true' : undefined"
    :aria-busy="(loading || refreshing) || undefined"
    :class="[
      'admin-data-table relative min-w-0 max-w-full bg-[var(--md-sys-color-surface-container-low)]',
      stackOnMobile ? 'admin-data-table--stack' : ''
    ]"
  >
    <div
      v-if="(loading || refreshing) && rows.length > 0"
      class="ui-table__progress"
      aria-hidden="true"
    />
    <table
      class="w-full text-sm"
      :aria-label="resolvedAriaLabel"
      :aria-labelledby="resolvedAriaLabelledby"
    >
      <caption v-if="captionText" class="sr-only">
        {{ captionText }}
      </caption>
      <thead class="admin-data-table__head text-[var(--md-sys-color-on-surface-variant)]">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :style="colStyle(col)"
            :class="[
              'h-10 whitespace-nowrap px-3 text-xs font-semibold tracking-wide sm:px-4',
              alignClass[col.align ?? 'left']
            ]"
          >
            <slot :name="`header-${col.key}`" :column="col">
              {{ col.label }}
            </slot>
          </th>
        </tr>
      </thead>
      <tbody :class="[(loading || refreshing) && rows.length > 0 ? 'opacity-65 transition-opacity' : '']">
        <tr v-if="loading && !rows.length" class="admin-data-table__status-row">
          <td :colspan="columns.length" class="py-12 text-center text-[var(--md-sys-color-on-surface-variant)]">
            <slot name="loading">
              <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
            </slot>
          </td>
        </tr>
        <tr v-else-if="!rows.length" class="admin-data-table__status-row">
          <td :colspan="columns.length" class="p-0 text-center text-[var(--md-sys-color-on-surface-variant)]">
            <slot name="empty">
              <EmptyState plain :message="emptyText" />
            </slot>
          </td>
        </tr>
        <tr
          v-for="(row, idx) in rows"
          v-else
          :key="resolveKey(row, idx)"
          class="ui-table__row hover:bg-[var(--md-sys-color-surface-container)]"
        >
          <td
            v-for="(col, colIdx) in columns"
            :key="col.key"
            :style="colStyle(col)"
            :data-column="col.key"
            :data-label="col.label || undefined"
            :data-cell-role="colIdx === 0 ? 'primary' : (isActionColumn(col, colIdx) ? 'actions' : 'meta')"
            :class="[
              'h-11 px-3 py-1.5 tabular-nums text-[var(--md-sys-color-on-surface)] sm:px-4',
              alignClass[col.align ?? 'left']
            ]"
          >
            <slot
              :name="`cell-${col.key}`"
              :row="row"
              :column="col"
              :index="idx"
            >
              {{ readCellText(row, col.key) }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.admin-data-table {
  overflow-x: auto;
  overflow-y: hidden;
  border: none;
  border-radius: var(--admin-docked-radius, var(--admin-card-radius, 1.125rem));
}
.admin-data-table__status-row > td {
  height: auto !important;
}
.admin-data-table__status-row :deep(.ui-empty-state) {
  min-height: 11.5rem;
  gap: 0.75rem;
  padding: 2.25rem 1.25rem;
}
.admin-data-table__status-row :deep(.ui-state__symbol) {
  width: 3rem;
  height: 3rem;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}
.admin-data-table__status-row :deep(.ui-state__symbol svg),
.admin-data-table__status-row :deep(.ui-state__symbol [data-testid="empty-state-icon"]) {
  width: 1.375rem;
  height: 1.375rem;
}
.admin-data-table > table {
  --admin-docked-border-width: initial;
  --admin-docked-radius: initial;
}
.admin-data-table__head {
  background: rgba(121, 116, 126, 0.05);
}
.ui-table__row {
  border-top: 1px solid rgba(121, 116, 126, 0.14);
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.ui-table__progress {
  position: sticky;
  left: 0;
  height: 2px;
  width: 100%;
  overflow: hidden;
  background: rgba(103, 80, 164, 0.18);
}
@supports (color: color-mix(in srgb, red, blue)) {
  .admin-data-table__head {
    background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 45%, var(--md-sys-color-surface-container-low));
  }
  .ui-table__row {
    border-top-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
  }
  .ui-table__progress {
    background: color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent);
  }
}
.ui-table__progress::after {
  content: '';
  display: block;
  height: 100%;
  width: 38%;
  background: var(--md-sys-color-primary);
  animation: ui-table-indeterminate 1.1s infinite ease-in-out;
}
@keyframes ui-table-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(360%); }
}

@media (max-width: 767.98px) {
  .admin-data-table--stack {
    overflow: visible;
  }
  .admin-data-table--stack > table > tbody:has(> .admin-data-table__status-row) {
    padding: 0;
  }
  .admin-data-table--stack > table {
    display: block;
    width: 100%;
  }
  .admin-data-table--stack .admin-data-table__head {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .admin-data-table--stack > table > tbody {
    display: grid;
    gap: 0.625rem;
    padding: 0.625rem;
  }
  .admin-data-table--stack .admin-data-table__status-row,
  .admin-data-table--stack .admin-data-table__status-row > td {
    display: block;
    width: 100% !important;
    min-width: 0 !important;
    height: auto !important;
  }
  .admin-data-table--stack .ui-table__row {
    display: grid;
    gap: 0.375rem;
    border: none;
    border-radius: 0.875rem;
    background: var(--md-sys-color-surface-container);
    padding: 0.75rem 0.875rem;
  }
  .admin-data-table--stack .ui-table__row > td {
    display: flex;
    width: 100% !important;
    min-width: 0 !important;
    height: auto !important;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.125rem 0;
    text-align: left;
  }
  .admin-data-table--stack .ui-table__row > td[data-cell-role="primary"] {
    padding-bottom: 0.25rem;
    font-weight: 600;
  }
  .admin-data-table--stack .ui-table__row > td[data-cell-role="meta"][data-label]::before {
    content: attr(data-label);
    flex-shrink: 0;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--md-sys-color-on-surface-variant);
  }
  .admin-data-table--stack .ui-table__row > td[data-cell-role="actions"] {
    margin-top: 0.25rem;
    justify-content: flex-end;
    border-top: 1px solid rgba(121, 116, 126, 0.14);
    padding-top: 0.5rem;
  }
  @supports (color: color-mix(in srgb, red, blue)) {
    .admin-data-table--stack .ui-table__row > td[data-cell-role="actions"] {
      border-top-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-table__row { transition: none; }
  .ui-table__progress::after { animation: none; width: 100%; opacity: 0.6; }
}
</style>
