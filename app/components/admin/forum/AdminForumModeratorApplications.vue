<script setup lang="ts">
/**
 * 论坛管理·版主申请收件箱。
 *
 * 批准即授权（后端同事务写 forum.board_moderator + 审计），所以这一页只有管理员进得来——
 * 版主不能自己发展下线。默认只看待处理的，切换到"全部"才看历史。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar from '../AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { formatMessageTime } from '../../../utils/messageTime'
import {
  fetchAdminForumModeratorApplications,
  handleAdminForumModeratorApplication,
  type AdminForumApplicationStatus,
  type AdminForumModeratorApplication
} from '../../../features/forum/api/admin'

const { t } = useI18n()
const feedback = useFeedback()

const STATUS_FILTERS: Array<AdminForumApplicationStatus | 'ALL'> = ['PENDING', 'APPROVED', 'REJECTED', 'ALL']

const rows = ref<AdminForumModeratorApplication[]>([])
const pending = ref(false)
const saving = ref(false)
const status = ref<AdminForumApplicationStatus | 'ALL'>('PENDING')
/** 处置弹层：目标申请 + 决定；null 关闭 */
const deciding = ref<{ target: AdminForumModeratorApplication, decision: 'approve' | 'reject' } | null>(null)
const note = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; pending.value = false; saving.value = false; deciding.value = null; note.value = ''
}, { flush: 'sync' })

const statusTabs = computed(() => STATUS_FILTERS.map(key => ({
  key,
  label: t(`admin.forum.applications.filters.${key}`)
})))

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'applicant', label: t('admin.forum.applications.columns.applicant') },
  { key: 'board', label: t('admin.forum.applications.columns.board'), width: '10rem' },
  { key: 'reason', label: t('admin.forum.applications.columns.reason') },
  { key: 'status', label: t('admin.forum.applications.columns.status'), width: '7rem' },
  { key: 'createdAt', label: t('admin.forum.applications.columns.createdAt'), width: '9rem' },
  { key: 'actions', label: t('admin.forum.applications.columns.actions'), align: 'right', width: '11rem' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchAdminForumModeratorApplications(status.value === 'ALL' ? undefined : status.value, { signal: request.signal })
    if (request.current()) rows.value = result
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function openDecision(target: AdminForumModeratorApplication, decision: 'approve' | 'reject') {
  deciding.value = { target, decision }
  note.value = ''
}

async function confirmDecision() {
  const current = deciding.value
  if (!current || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    const message = await handleAdminForumModeratorApplication(
      current.target.id, current.decision, note.value.trim() || undefined, { signal: request.signal })
    if (!request.current()) return
    feedback.success(message)
    if (deciding.value === current) deciding.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

watch(status, () => { void load() })
onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="space-y-3">
    <AdminListToolbar
      :tabs="statusTabs"
      :active-key="status"
      :tabs-label="t('admin.forum.applications.statusFilterLabel')"
      :count-label="t('admin.forum.applications.count', { count: rows.length })"
      :pending="pending"
      test-id="admin-forum-applications-toolbar"
      @update:active-key="status = $event as AdminForumApplicationStatus | 'ALL'"
      @refresh="load"
    />

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="t('admin.forum.applications.empty')"
      data-testid="admin-forum-applications-table"
    >
      <template #cell-applicant="{ row }">
        <div class="flex min-w-0 items-center gap-2">
          <img
            v-if="(row as AdminForumModeratorApplication).avatarUrl"
            loading="lazy"
            decoding="async"
            :src="(row as AdminForumModeratorApplication).avatarUrl"
            :alt="(row as AdminForumModeratorApplication).displayName"
            class="size-7 shrink-0 rounded-full object-cover"
          >
          <span class="truncate font-semibold">{{ (row as AdminForumModeratorApplication).displayName }}</span>
        </div>
      </template>
      <template #cell-reason="{ row }">
        <span class="line-clamp-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ (row as AdminForumModeratorApplication).reason || '—' }}
        </span>
      </template>
      <template #cell-status="{ row }">
        <span
          :class="[
            'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
            (row as AdminForumModeratorApplication).status === 'PENDING'
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
              : (row as AdminForumModeratorApplication).status === 'APPROVED'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          ]"
        >
          {{ t(`admin.forum.applications.status.${(row as AdminForumModeratorApplication).status}`) }}
        </span>
      </template>
      <template #cell-createdAt="{ row }">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ formatMessageTime((row as AdminForumModeratorApplication).createdAt) }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <!-- 已处理的申请不再给动作：重复批准只会造成重复审计 -->
        <template v-if="(row as AdminForumModeratorApplication).status === 'PENDING'">
          <md-text-button
            type="button"
            data-testid="admin-forum-application-approve"
            @click="openDecision(row as AdminForumModeratorApplication, 'approve')"
          >
            {{ t('admin.forum.applications.approve') }}
          </md-text-button>
          <md-text-button
            type="button"
            data-testid="admin-forum-application-reject"
            @click="openDecision(row as AdminForumModeratorApplication, 'reject')"
          >
            {{ t('admin.forum.applications.reject') }}
          </md-text-button>
        </template>
        <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">—</span>
      </template>
    </DataTable>

    <ModalDialog
      :open="deciding !== null"
      data-testid="admin-forum-application-dialog"
      icon="i-lucide-user-check"
      :title="deciding?.decision === 'reject'
        ? t('admin.forum.applications.rejectTitle')
        : t('admin.forum.applications.approveTitle')"
      @close="deciding = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('admin.forum.applications.decisionHint', {
            user: deciding?.target.displayName ?? '',
            board: deciding?.target.boardName ?? ''
          }) }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.applications.note') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="note"
              rows="3"
              data-testid="admin-forum-application-note"
              :placeholder="t('admin.forum.applications.note')"
              maxlength="500"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deciding = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-application-confirm"
          :disabled="saving"
          :class="['ui-dialog-btn', deciding?.decision === 'reject' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          @click="confirmDecision"
        >
          {{ t('admin.forum.boards.form.save') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
