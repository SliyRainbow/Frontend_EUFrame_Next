<script setup lang="ts">
/**
 * 举报中心面板：作品 / 帖子 / 回复 / 评论 / 用户的违规举报统一受理队列。
 *
 * 受理时先完成目标内容联动处置与违规作者禁言，全部前置动作成功后再结案举报单，
 * 并支持对同一目标的其余待处理举报一键并案结案。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import SmileyText from '../../shared/SmileyText.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import AdminReportHandleDialog, { type ReportTargetAction } from './AdminReportHandleDialog.vue'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useAdminReportBadge } from '../../../composables/admin/useAdminReportBadge'
import { muteUser } from '../../../features/moderation/api/sanctionAdmin'
import { deleteAdminForumReply, takeDownAdminForumTopic } from '../../../features/forum/api/admin'
import { deleteModerationComment } from '../../../features/content/api/commentModeration'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  fetchAdminReports,
  handleAdminReport,
  type AdminReportItem,
  type AdminReportStatus
} from '../../../features/moderation/api/reportAdmin'
import type { ReportTargetType } from '../../../features/moderation/api/reports'

const { t, locale } = useI18n()
const feedback = useFeedback()
const reportBadge = useAdminReportBadge()
const navBadges = useAdminNavBadges()

const STATUS_FILTERS: AdminReportStatus[] = ['OPEN', 'RESOLVED', 'DISMISSED']
const TYPE_FILTERS: Array<ReportTargetType | ''> = ['', 'ARTICLE', 'TOPIC', 'REPLY', 'COMMENT', 'USER']
const TARGET_ACTIONS: Partial<Record<ReportTargetType, ReportTargetAction>> = {
  COMMENT: 'deleteComment',
  REPLY: 'deleteReply',
  TOPIC: 'takeDownTopic'
}

const status = ref<AdminReportStatus>('OPEN')
const targetType = ref<ReportTargetType | ''>('')
const rows = ref<AdminReportItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

const handling = ref<{ report: AdminReportItem, action: 'resolve' | 'dismiss' } | null>(null)
const note = ref('')
const actOnTarget = ref(false)
const muteAuthor = ref(false)
const muteDays = ref<number | null>(3)
const resolveSiblings = ref(true)

const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, targetType.value]))
const writes = useRequestScope(() => JSON.stringify([sessionKey.value, handling.value?.report.id, handling.value?.action]))

watch(sessionKey, () => {
  rows.value = []
  page.value = 1
  totalPages.value = totalElements.value = 0
  pending.value = false
  loadFailed.value = false
  handling.value = null
  busyId.value = null
  note.value = ''
  actOnTarget.value = muteAuthor.value = false
  resolveSiblings.value = true
  muteDays.value = 3
}, { flush: 'sync' })

const canMuteAuthor = computed(() => {
  const target = handling.value
  if (!target || target.action !== 'resolve') return false
  return Boolean(target.report.targetAuthorId) && !target.report.targetAuthorMuted
})

const targetAction = computed<ReportTargetAction | null>(() => {
  const target = handling.value
  if (!target || target.action !== 'resolve' || target.report.targetMissing) return null
  return TARGET_ACTIONS[target.report.targetType] ?? null
})

const siblingReportIds = computed<string[]>(() => {
  const current = handling.value?.report
  if (!current) return []
  return rows.value
    .filter(item => item.status === 'OPEN'
      && item.id !== current.id
      && item.targetType === current.targetType
      && item.targetId === current.targetId)
    .map(item => item.id)
})

const noteRequired = computed(() =>
  (actOnTarget.value && targetAction.value !== null) || (muteAuthor.value && canMuteAuthor.value)
)

function runTargetAction(action: ReportTargetAction, report: AdminReportItem, reason: string, signal: AbortSignal): Promise<unknown> {
  switch (action) {
    case 'deleteComment': return deleteModerationComment(report.targetId, reason, { signal })
    case 'deleteReply': return deleteAdminForumReply(report.targetId, reason, { signal })
    case 'takeDownTopic': return takeDownAdminForumTopic(report.targetId, reason, { signal })
  }
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'target', label: t('admin.reports.columns.target') },
  { key: 'reason', label: t('admin.reports.columns.reason'), width: '7rem' },
  { key: 'reporter', label: t('admin.reports.columns.reporter'), width: '8rem' },
  { key: 'status', label: t('admin.reports.columns.status'), width: '6rem' },
  { key: 'handled', label: t('admin.reports.columns.handled'), width: '11rem' },
  { key: 'createdAt', label: t('admin.reports.columns.createdAt'), width: '9.5rem' },
  { key: 'actions', label: t('admin.reports.columns.actions'), align: 'right', width: '11rem' }
])

async function load(nextPage = 1, silent = false) {
  const request = reads.begin(true)
  if (!silent) pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAdminReports({
      status: status.value,
      targetType: targetType.value || undefined,
      page: nextPage,
      size: 20
    }, { signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    page.value = result.number + 1
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

const statusTabs = computed<AdminToolbarTab[]>(() =>
  STATUS_FILTERS.map(key => ({
    key,
    label: t(`admin.reports.statusFilters.${key}`)
  }))
)

function selectStatusTab(next: string) {
  const resolved = next as AdminReportStatus
  if (status.value === resolved) return
  status.value = resolved
  void load(1)
}

function pickType(next: ReportTargetType | '', event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (targetType.value === next) {
    chip.selected = true
    return
  }
  targetType.value = next
  void load(1)
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function openHandle(report: AdminReportItem, action: 'resolve' | 'dismiss') {
  handling.value = { report, action }
  note.value = ''
  actOnTarget.value = false
  muteAuthor.value = false
  resolveSiblings.value = true
  muteDays.value = 3
}

async function confirmHandle() {
  const target = handling.value
  if (!target || busyId.value) return
  const trimmedNote = note.value.trim()
  if (noteRequired.value && !trimmedNote) return
  const request = writes.begin()
  const chosenAction = actOnTarget.value ? targetAction.value : null
  const chosenMute = muteAuthor.value && canMuteAuthor.value
  const chosenDays = muteDays.value
  const siblingsToClose = resolveSiblings.value ? [...siblingReportIds.value] : []
  busyId.value = target.report.id
  try {
    if (chosenAction) {
      try {
        await runTargetAction(chosenAction, target.report, trimmedNote, request.signal)
      } catch (error) {
        if (!(error instanceof ApiError && (error.status === 404 || error.status === 409))) throw error
      }
    }
    if (!request.current()) return
    if (chosenMute && target.report.targetAuthorId) {
      await muteUser(target.report.targetAuthorId, {
        days: chosenDays,
        reason: trimmedNote || t('admin.reports.muteDefaultReason')
      }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.reports.muteSuccess'))
    }
    await handleAdminReport(target.report.id, {
      action: target.action,
      note: trimmedNote || undefined
    }, { signal: request.signal })
    if (!request.current()) return
    if (siblingsToClose.length > 0) {
      await Promise.allSettled(
        siblingsToClose.map(siblingId => handleAdminReport(siblingId, {
          action: target.action,
          note: trimmedNote || undefined
        }, { signal: request.signal }))
      )
    }
    if (!request.current()) return
    feedback.success(target.action === 'dismiss'
      ? t('admin.reports.dismissSuccess')
      : chosenAction
        ? t(`admin.reports.targetActions.${chosenAction}.success`)
        : t('admin.reports.resolveSuccess'))
    handling.value = null
    busyId.value = null
    await Promise.all([load(page.value, true), reportBadge.refresh(), navBadges.refresh?.()])
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function formatDate(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function typeLabel(value: ReportTargetType | ''): string {
  return value ? t(`admin.reports.targetType.${value}`) : t('admin.reports.allTypes')
}

onMounted(() => { void load(1) })
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-reports-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-flag"
      :title="t('admin.reports.title')"
      :description="t('admin.reports.description')"
    />

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-reports-toolbar"
        :tabs="statusTabs"
        :active-key="status"
        :tabs-label="t('admin.reports.statusFilterLabel')"
        :pending="pending"
        @update:active-key="selectStatusTab"
      >
        <template #filters>
          <span class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-filter" class="size-3.5" />
            {{ t('admin.reports.typeFilterLabel') }}
          </span>
          <md-chip-set :aria-label="t('admin.reports.typeFilterLabel')">
            <md-filter-chip
              v-for="filter in TYPE_FILTERS"
              :key="filter || 'all'"
              :data-testid="`admin-reports-type-${filter || 'all'}`"
              :label="typeLabel(filter)"
              :selected="targetType === filter"
              @click="pickType(filter, $event)"
            />
          </md-chip-set>
        </template>
      </AdminListToolbar>

      <LoadErrorState
        v-if="loadFailed && !rows.length"
        compact
        :message="t('admin.common.operationFailed')"
        :pending="pending"
        @retry="load(page)"
      />

      <DataTable
        v-else
        :columns="columns"
        :rows="rows"
        :loading="pending && !rows.length"
        :refreshing="pending && rows.length > 0"
        :empty-text="t('admin.reports.empty')"
        data-testid="admin-reports-table"
      >
        <template #cell-target="{ row }">
          <div class="min-w-0">
            <p class="flex items-center gap-1.5">
              <span class="shrink-0 rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 text-[0.6875rem]">
                {{ t(`admin.reports.targetType.${(row as AdminReportItem).targetType}`) }}
              </span>
              <span
                v-if="(row as AdminReportItem).targetMissing"
                class="truncate text-sm italic text-[var(--md-sys-color-on-surface-variant)]"
              >{{ t('admin.reports.targetMissing') }}</span>
              <span v-else class="truncate text-sm"><SmileyText :text="(row as AdminReportItem).targetExcerpt" /></span>
            </p>
            <p v-if="(row as AdminReportItem).detail" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ (row as AdminReportItem).detail }}
            </p>
          </div>
        </template>
        <template #cell-reason="{ row }">
          <StatusBadge size="sm" tone="neutral" :label="t(`admin.reports.reasons.${(row as AdminReportItem).reason}`)" />
        </template>
        <template #cell-reporter="{ row }">
          <NuxtLink
            v-if="(row as AdminReportItem).reporterId"
            :to="`/admin/users/${(row as AdminReportItem).reporterId}`"
            class="admin-entity-chip"
          ><UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" /><span class="truncate">{{ (row as AdminReportItem).reporterName }}</span></NuxtLink>
          <span v-else class="truncate text-xs">{{ (row as AdminReportItem).reporterName }}</span>
        </template>
        <template #cell-status="{ row }">
          <StatusBadge
            :tone="(row as AdminReportItem).status === 'OPEN' ? 'warning' : (row as AdminReportItem).status === 'RESOLVED' ? 'success' : 'neutral'"
            :label="t(`admin.reports.status.${(row as AdminReportItem).status}`)"
          />
        </template>
        <template #cell-handled="{ row }">
          <div v-if="(row as AdminReportItem).handledByName" class="min-w-0">
            <p class="truncate text-xs">
              {{ t('admin.reports.handledBy', {
                name: (row as AdminReportItem).handledByName,
                time: formatDate((row as AdminReportItem).handledAt)
              }) }}
            </p>
            <p v-if="(row as AdminReportItem).handledNote" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ (row as AdminReportItem).handledNote }}
            </p>
          </div>
        </template>
        <template #cell-createdAt="{ row }">
          <span class="text-xs">{{ formatDate((row as AdminReportItem).createdAt) }}</span>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex items-center justify-end gap-0.5">
            <md-text-button
              v-if="(row as AdminReportItem).targetLink"
              :href="(row as AdminReportItem).targetLink"
              target="_blank"
            >
              {{ t('admin.reports.view') }}
            </md-text-button>
            <template v-if="(row as AdminReportItem).status === 'OPEN'">
              <md-text-button
                class="success-action"
                type="button"
                data-testid="admin-report-resolve"
                :disabled="busyId !== null"
                @click="openHandle(row as AdminReportItem, 'resolve')"
              >
                {{ t('admin.reports.resolve') }}
              </md-text-button>
              <md-text-button
                type="button"
                data-testid="admin-report-dismiss"
                :disabled="busyId !== null"
                @click="openHandle(row as AdminReportItem, 'dismiss')"
              >
                {{ t('admin.reports.dismiss') }}
              </md-text-button>
            </template>
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="totalPages > 1"
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="load($event)"
      />
    </div>

    <AdminReportHandleDialog
      v-model:note="note"
      v-model:act-on-target="actOnTarget"
      v-model:mute-author="muteAuthor"
      v-model:mute-days="muteDays"
      v-model:resolve-siblings="resolveSiblings"
      :handling="handling"
      :sibling-count="siblingReportIds.length"
      :busy="busyId !== null"
      @close="handling = null"
      @confirm="confirmHandle"
    />
  </div>
</template>

<style scoped>
.success-action {
  --md-text-button-label-text-color: var(--md-custom-color-success);
  --md-text-button-hover-label-text-color: var(--md-custom-color-success);
  --md-text-button-pressed-label-text-color: var(--md-custom-color-success);
}
</style>
