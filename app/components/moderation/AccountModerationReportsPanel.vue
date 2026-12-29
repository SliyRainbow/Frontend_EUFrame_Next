<script setup lang="ts">
/**
 * 我的举报面板：状态筛选 + 分页列表 + 状态徽标 + 目标摘要/直达链接（处理已删除目标）+ 处置说明与时间戳。
 */
import { useI18n } from '#imports'
import EmptyState from '../ui/EmptyState.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import StatusBadge, { type StatusTone } from '../ui/StatusBadge.vue'
import { REPORT_STATUSES, type MyReportItem } from '../../features/moderation/api/reports'
import type { ReportStatusFilter } from '../../composables/moderation/useAccountModeration'
import { formatBusinessDateTime } from '../../utils/dateTime'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { safeInternalRoute } from '../../utils/safeUrl'

defineProps<{
  reports: readonly MyReportItem[]
  statusFilter: ReportStatusFilter
  page: number
  totalPages: number
  totalElements: number
  loaded: boolean
  pending: boolean
  error: unknown
}>()

const emit = defineEmits<{
  (e: 'filter', status: ReportStatusFilter): void
  (e: 'page', page: number): void
  (e: 'retry'): void
}>()

const { t, locale } = useI18n()

const FILTER_OPTIONS: ReadonlyArray<{ value: ReportStatusFilter, labelKey: string }> = [
  { value: '', labelKey: 'account.moderation.reports.filters.ALL' },
  ...REPORT_STATUSES.map(status => ({
    value: status as ReportStatusFilter,
    labelKey: `account.moderation.reports.filters.${status}`
  }))
]

const STATUS_TONE: Record<string, StatusTone> = {
  OPEN: 'warning',
  RESOLVED: 'success',
  DISMISSED: 'neutral'
}

const KNOWN_TARGET_TYPES = new Set(['ARTICLE', 'TOPIC', 'REPLY', 'COMMENT', 'USER'])
const KNOWN_REASONS = new Set(['SPAM', 'ABUSE', 'ILLEGAL', 'PORN', 'OTHER'])

function statusTone(status: string): StatusTone {
  return STATUS_TONE[status] ?? 'neutral'
}

function statusLabel(status: string): string {
  if (status === 'OPEN') return t('account.moderation.reports.status.OPEN')
  if (status === 'RESOLVED') return t('account.moderation.reports.status.RESOLVED')
  if (status === 'DISMISSED') return t('account.moderation.reports.status.DISMISSED')
  return status
}

function targetTypeLabel(targetType: string): string {
  return KNOWN_TARGET_TYPES.has(targetType) ? t(`report.targets.${targetType}`) : targetType
}

function reasonLabel(reason: string): string {
  return KNOWN_REASONS.has(reason) ? t(`report.reasons.${reason}`) : reason
}

function safeTargetLink(item: MyReportItem): string | null {
  if (item.targetMissing) return null
  return safeInternalRoute(item.targetLink) || null
}

function formatTime(iso: string | null): string {
  return formatBusinessDateTime(iso, locale.value)
}

function targetDisplayText(item: MyReportItem): string {
  if (item.targetExcerpt?.trim()) return item.targetExcerpt.trim()
  return t('account.moderation.reports.targetFallback', {
    type: targetTypeLabel(item.targetType),
    id: item.targetId
  })
}
</script>

<template>
  <div data-testid="moderation-reports-panel" class="space-y-4">
    <div
      role="group"
      :aria-label="t('account.moderation.reports.filterLabel')"
      data-testid="moderation-reports-filters"
      class="flex flex-wrap items-center gap-1.5"
    >
      <button
        v-for="option in FILTER_OPTIONS"
        :key="option.value || 'ALL'"
        type="button"
        :data-testid="`moderation-reports-filter-${option.value || 'ALL'}`"
        :aria-pressed="statusFilter === option.value"
        :disabled="pending"
        :class="[
          'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60',
          statusFilter === option.value
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'
        ]"
        @click="emit('filter', option.value)"
      >
        {{ t(option.labelKey) }}
      </button>
    </div>

    <LoadErrorState
      v-if="error !== null"
      data-testid="moderation-reports-error"
      :compact="loaded"
      :message="resolveErrorMessage(error, t, 'account.moderation.reports.loadFailed')"
      :retry-label="t('account.moderation.reports.retry')"
      retry-test-id="moderation-reports-retry"
      :pending="pending"
      @retry="emit('retry')"
    />

    <div
      v-if="!loaded && error === null"
      data-testid="moderation-reports-skeleton"
      class="space-y-3"
      aria-hidden="true"
    >
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="loaded && reports.length === 0"
      plain
      icon="i-lucide-flag"
      data-testid="moderation-reports-empty"
      :message="t(statusFilter ? 'account.moderation.reports.emptyFiltered' : 'account.moderation.reports.empty')"
    />

    <ul v-else-if="loaded" data-testid="moderation-reports-list" class="space-y-3">
      <li
        v-for="item in reports"
        :key="item.id"
        :data-testid="`moderation-report-item-${item.id}`"
        class="ef-account-subcard space-y-2.5 p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge
              :data-testid="`moderation-report-status-${item.id}`"
              :tone="statusTone(item.status)"
              :label="statusLabel(item.status)"
            />
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ targetTypeLabel(item.targetType) }}
            </span>
          </div>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('account.moderation.reports.submittedAt', { time: formatTime(item.createdAt) }) }}
          </span>
        </div>

        <div class="space-y-1">
          <div v-if="item.targetMissing" :data-testid="`moderation-report-missing-${item.id}`" class="space-y-0.5">
            <p class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.moderation.reports.targetMissing') }}
            </p>
            <p v-if="item.targetExcerpt" class="line-clamp-2 text-xs text-[var(--md-sys-color-on-surface-variant)] opacity-80">
              {{ item.targetExcerpt }}
            </p>
          </div>

          <div v-else class="flex flex-wrap items-baseline justify-between gap-2">
            <NuxtLink
              v-if="safeTargetLink(item)"
              :to="safeTargetLink(item)!"
              :data-testid="`moderation-report-link-${item.id}`"
              class="inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:underline"
            >
              <span class="truncate">{{ targetDisplayText(item) }}</span>
              <UIcon name="i-lucide-external-link" class="size-3.5 shrink-0" />
            </NuxtLink>
            <p v-else class="min-w-0 truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ targetDisplayText(item) }}
            </p>
          </div>

          <p class="text-xs text-[var(--md-sys-color-on-surface)]">
            {{ t('account.moderation.reports.reasonPrefix', { reason: reasonLabel(item.reason) }) }}
          </p>
          <p v-if="item.detail" class="whitespace-pre-wrap break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('account.moderation.reports.detailPrefix', { detail: item.detail }) }}
          </p>
        </div>

        <div
          v-if="item.handleNote || item.handledAt"
          :data-testid="`moderation-report-disposition-${item.id}`"
          class="space-y-1 rounded-xl bg-[var(--md-sys-color-surface-container)] px-3 py-2.5 text-xs"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('account.moderation.reports.handleNoteLabel') }}
            </span>
            <span v-if="item.handledAt" class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.moderation.reports.handledAt', { time: formatTime(item.handledAt) }) }}
            </span>
          </div>
          <p v-if="item.handleNote" class="whitespace-pre-wrap break-words text-[var(--md-sys-color-on-surface-variant)]">
            {{ item.handleNote }}
          </p>
        </div>
      </li>
    </ul>

    <nav
      v-if="loaded && totalPages > 1"
      data-testid="moderation-reports-pagination"
      :aria-label="t('account.moderation.reports.pagination')"
      class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-[var(--md-sys-color-on-surface-variant)] dark:border-slate-800"
    >
      <span class="font-medium">
        {{ t('account.moderation.reports.pageInfo', { page, total: totalPages, count: totalElements }) }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          data-testid="moderation-reports-prev"
          :disabled="page <= 1 || pending"
          class="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-50"
          @click="emit('page', page - 1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-3.5" />
          <span>{{ t('account.moderation.reports.prev') }}</span>
        </button>
        <button
          type="button"
          data-testid="moderation-reports-next"
          :disabled="page >= totalPages || pending"
          class="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-50"
          @click="emit('page', page + 1)"
        >
          <span>{{ t('account.moderation.reports.next') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3.5" />
        </button>
      </div>
    </nav>
  </div>
</template>
