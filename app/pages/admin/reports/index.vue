<script setup lang="ts">
/**
 * 举报中心：作品 / 帖子 / 回复 / 评论 / 用户的举报统一队列。
 * 目标摘要与跳转链接由后端各域解析器给出。
 *
 * 受理时可以顺手处置被举报的内容，让一次举报在这里就能处理完：评论、回复直接删，帖子隐藏
 * （论坛管理里能恢复），作者可以一并禁言。作品的下架、删除要选原因分类、看清修订稿，
 * 交给审核台，这里只给入口。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import SmileyText from '../../../components/shared/SmileyText.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import { useAdminReportBadge } from '../../../composables/admin/useAdminReportBadge'
import { MUTE_DURATION_OPTIONS, muteUser } from '../../../features/moderation/api/sanctionAdmin'
import { deleteAdminForumReply, hideAdminForumTopic } from '../../../features/forum/api/admin'
import { deleteModerationComment } from '../../../features/content/api/commentModeration'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import {
  fetchAdminReports,
  handleAdminReport,
  type AdminReportItem,
  type AdminReportStatus
} from '../../../features/moderation/api/reportAdmin'
import type { ReportTargetType } from '../../../features/moderation/api/reports'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t, locale } = useI18n()
const feedback = useFeedback()
const reportBadge = useAdminReportBadge()
useSeo({ title: () => t('admin.reports.title'), robots: 'noindex,nofollow' })

const STATUS_FILTERS: AdminReportStatus[] = ['OPEN', 'RESOLVED', 'DISMISSED']
const TYPE_FILTERS: Array<ReportTargetType | ''> = ['', 'ARTICLE', 'TOPIC', 'REPLY', 'COMMENT', 'USER']

const status = ref<AdminReportStatus>('OPEN')
const targetType = ref<ReportTargetType | ''>('')
const rows = ref<AdminReportItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

/** 处置弹层：目标举报 + 动作 + 备注 */
const handling = ref<{ report: AdminReportItem, action: 'resolve' | 'dismiss' } | null>(null)
const note = ref('')

/** 顺手禁言：只在「受理」且作者可查且尚未被禁言时给出这个选项。 */
const muteAuthor = ref(false)
const muteDays = ref<number | null>(3)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, targetType.value]))
const writes = useRequestScope(() => JSON.stringify([sessionKey.value, handling.value?.report.id, handling.value?.action]))
const canMuteAuthor = computed(() => {
  const target = handling.value
  if (!target || target.action !== 'resolve') return false
  return Boolean(target.report.targetAuthorId) && !target.report.targetAuthorMuted
})

/** 受理时能在这里直接处置的内容；内容已经不在了就没什么可处置的 */
type TargetAction = 'deleteComment' | 'deleteReply' | 'hideTopic'
const TARGET_ACTIONS: Partial<Record<ReportTargetType, TargetAction>> = {
  COMMENT: 'deleteComment',
  REPLY: 'deleteReply',
  TOPIC: 'hideTopic'
}
const actOnTarget = ref(false)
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
  muteDays.value = 3
}, { flush: 'sync' })
const targetAction = computed<TargetAction | null>(() => {
  const target = handling.value
  if (!target || target.action !== 'resolve' || target.report.targetMissing) return null
  return TARGET_ACTIONS[target.report.targetType] ?? null
})
const reviewDeskLink = computed(() => {
  const target = handling.value
  if (!target || target.action !== 'resolve' || target.report.targetMissing || target.report.targetType !== 'ARTICLE') return ''
  return `/admin/content?review=${encodeURIComponent(target.report.targetId)}`
})
/** 处置了内容或顺手禁言作者就必须写说明：内容作者会在通知与禁言提示里看到它 */
const noteRequired = computed(() => (actOnTarget.value && targetAction.value !== null) || (muteAuthor.value && canMuteAuthor.value))

function runTargetAction(action: TargetAction, report: AdminReportItem, reason: string, signal: AbortSignal): Promise<unknown> {
  switch (action) {
    case 'deleteComment': return deleteModerationComment(report.targetId, reason, { signal })
    case 'deleteReply': return deleteAdminForumReply(report.targetId, reason, { signal })
    case 'hideTopic': return hideAdminForumTopic(report.targetId, reason, { signal })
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

/**
 * md-filter-chip 点击会自行翻转 selected；再点当前项时数据没变、Vue 不重渲染，
 * chip 会停在错误视觉上，所以要按权威状态回写。
 */
function pickStatus(next: AdminReportStatus, event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (status.value === next) {
    chip.selected = true
    return
  }
  status.value = next
  void load(1)
}

/** 禁言时长同样是单选 chip，回写理由见 pickStatus 的注释。 */
function pickMuteDays(next: number | null, event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (muteDays.value === next) {
    chip.selected = true
    return
  }
  muteDays.value = next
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
  muteDays.value = 3
}

async function confirmHandle() {
  const target = handling.value
  if (!target || busyId.value) return
  const trimmedNote = note.value.trim()
  if (noteRequired.value && !trimmedNote) return
  const request = writes.begin()
  const chosenAction = noteRequired.value ? targetAction.value : null
  const chosenMute = muteAuthor.value && canMuteAuthor.value
  const chosenDays = muteDays.value
  busyId.value = target.report.id
  try {
    // 先处置内容再结单：内容没处置掉（比如网络断了）时举报单还开着，可以再来一次；
    // 内容已经不在了（别的编辑先删了：404 / 409）也算处置完，照常结单。
    if (chosenAction) {
      try {
        await runTargetAction(chosenAction, target.report, trimmedNote, request.signal)
      } catch (error) {
        if (!(error instanceof ApiError && (error.status === 404 || error.status === 409))) throw error
      }
    }
    if (!request.current()) return
    await handleAdminReport(target.report.id, {
      action: target.action,
      note: trimmedNote || undefined
    }, { signal: request.signal })
    if (!request.current()) return
    // 禁言在工单处置之后单独发：即使禁言失败（比如对方已被别人禁了），
    // 工单也已经处理完，不会因为附加动作失败而让管理员重复处置一遍。
    if (chosenMute && target.report.targetAuthorId) {
      try {
        await muteUser(target.report.targetAuthorId, {
          days: chosenDays,
          reason: trimmedNote || t('admin.reports.muteDefaultReason')
        }, { signal: request.signal })
        if (!request.current()) return
        feedback.success(t('admin.reports.muteSuccess'))
      } catch (error) {
        if (!request.current()) return
        handleError(error)
      }
    }
    feedback.success(target.action === 'dismiss'
      ? t('admin.reports.dismissSuccess')
      : chosenAction
        ? t(`admin.reports.targetActions.${chosenAction}.success`)
        : t('admin.reports.resolveSuccess'))
    handling.value = null
    busyId.value = null
    // 侧栏角标与本页看同一份计数，处置完立刻掉一个
    await Promise.all([load(page.value, true), reportBadge.refresh()])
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

function muteDurationLabel(days: number | null): string {
  return days === null ? t('admin.sanctions.duration.forever') : t('admin.sanctions.duration.days', { count: days })
}

function typeLabel(value: ReportTargetType | ''): string {
  return value ? t(`admin.reports.targetType.${value}`) : t('admin.reports.allTypes')
}

onMounted(() => { void load(1) })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-reports-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-flag"
      :title="t('admin.reports.title')"
      :description="t('admin.reports.description')"
    >
      <template v-if="totalElements > 0" #actions>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.forum.applications.count', { count: totalElements }) }}
        </span>
      </template>
    </PageHeader>

    <div class="space-y-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-3">
      <md-chip-set :aria-label="t('admin.reports.statusFilterLabel')">
        <md-filter-chip
          v-for="filter in STATUS_FILTERS"
          :key="filter"
          :data-testid="`admin-reports-status-${filter}`"
          :label="t(`admin.reports.statusFilters.${filter}`)"
          :selected="status === filter"
          @click="pickStatus(filter, $event)"
        />
      </md-chip-set>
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
    </div>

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
        <AdminStatusBadge size="sm" tone="neutral" :label="t(`admin.reports.reasons.${(row as AdminReportItem).reason}`)" />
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
        <AdminStatusBadge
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
          <!-- href 让 md-text-button 内部渲染成真正的 <a>，保留新标签页/中键打开语义 -->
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

    <ModalDialog
      :open="handling !== null"
      data-testid="admin-report-dialog"
      icon="i-lucide-flag"
      max-width="34rem"
      :title="t('admin.reports.handleTitle')"
      @close="handling = null"
    >
      <div class="ui-dialog-form">
        <div v-if="handling" class="space-y-2 rounded-xl bg-[var(--md-sys-color-surface-container)] p-3 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <AdminStatusBadge size="sm" tone="neutral" :label="t(`admin.reports.targetType.${handling.report.targetType}`)" />
            <AdminStatusBadge size="sm" tone="warning" :label="t(`admin.reports.reasons.${handling.report.reason}`)" />
            <NuxtLink
              v-if="handling.report.targetAuthorId"
              :to="`/admin/users/${handling.report.targetAuthorId}`"
              target="_blank"
              class="admin-entity-chip ml-auto"
            >
              <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />
              <span>{{ handling.report.targetAuthorName || `UID ${handling.report.targetAuthorId}` }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-65" />
            </NuxtLink>
          </div>
          <p class="m-0 max-h-28 overflow-y-auto whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
            <SmileyText v-if="handling.report.targetExcerpt" :text="handling.report.targetExcerpt" />
            <template v-else>{{ t('admin.reports.targetMissing') }}</template>
          </p>
          <p v-if="handling.report.detail" class="m-0 border-t border-[var(--md-sys-color-outline-variant)] pt-2 whitespace-pre-line break-words text-[var(--md-sys-color-on-surface-variant)]">
            {{ handling.report.detail }}
          </p>
        </div>
        <!-- 处置被举报的内容：评论、回复、帖子在这里就能处理；作品交给审核台 -->
        <div
          v-if="targetAction"
          data-testid="admin-report-target-action"
          class="rounded-xl bg-[var(--md-sys-color-surface-container)]/60 p-3"
        >
          <label class="flex items-center gap-2 text-sm">
            <md-checkbox
              data-testid="admin-report-target-toggle"
              :checked="actOnTarget"
              @change="actOnTarget = !actOnTarget"
            />
            <span>{{ t(`admin.reports.targetActions.${targetAction}.label`) }}</span>
          </label>
          <p class="m-0 mt-1 pl-9 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`admin.reports.targetActions.${targetAction}.hint`) }}
          </p>
        </div>
        <p v-else-if="reviewDeskLink" class="m-0 flex items-center justify-between gap-2 text-sm">
          <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.reports.articleHint') }}</span>
          <a data-testid="admin-report-review-desk" :href="reviewDeskLink" target="_blank" class="ui-dialog-btn ui-dialog-btn--tonal !h-8 !px-3 !text-xs">
            {{ t('admin.reports.openReviewDesk') }}
          </a>
        </p>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ noteRequired ? t('admin.reports.noteRequired') : t('admin.reports.notePlaceholder') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="note"
              data-testid="admin-report-note"
              rows="3"
              :required="noteRequired"
              :maxlength="500"
              :placeholder="noteRequired ? t('admin.reports.noteRequired') : t('admin.reports.notePlaceholder')"
              class="ui-dialog-field__input"
            />
          </label>
        </div>

        <!-- 处置动作：受理时可顺手禁言作者，让举报闭环，而不是只把工单标成已处理 -->
        <div
          v-if="canMuteAuthor"
          data-testid="admin-report-mute"
          class="rounded-xl bg-[var(--md-sys-color-surface-container)]/60 p-3"
        >
          <label class="flex items-center gap-2 text-sm">
            <md-checkbox
              data-testid="admin-report-mute-toggle"
              :checked="muteAuthor"
              @change="muteAuthor = !muteAuthor"
            />
            <span>{{ t('admin.reports.muteAuthor', { name: handling?.report.targetAuthorName ?? '' }) }}</span>
          </label>
          <md-chip-set v-if="muteAuthor" class="mt-2" :aria-label="t('admin.sanctions.durationLabel')">
            <md-filter-chip
              v-for="days in MUTE_DURATION_OPTIONS"
              :key="days ?? 'forever'"
              :data-mute-days="days ?? 'forever'"
              :label="muteDurationLabel(days)"
              :selected="muteDays === days"
              @click="pickMuteDays(days, $event)"
            />
          </md-chip-set>
        </div>
        <p
          v-else-if="handling?.report.targetAuthorMuted"
          class="ui-dialog-field__hint m-0"
        >
          {{ t('admin.reports.alreadyMuted') }}
        </p>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="handling = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-report-confirm"
          :disabled="busyId !== null || (noteRequired && !note.trim())"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmHandle"
        >
          {{ t('admin.common.confirm') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.success-action {
  --md-text-button-label-text-color: var(--md-custom-color-success);
  --md-text-button-hover-label-text-color: var(--md-custom-color-success);
  --md-text-button-pressed-label-text-color: var(--md-custom-color-success);
}
</style>
