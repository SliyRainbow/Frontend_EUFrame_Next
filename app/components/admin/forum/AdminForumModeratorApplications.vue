<script setup lang="ts">
/**
 * 用户与风控 · 版主申请收件箱组件：
 * 批准即授权（后端同事务写 forum.board_moderator + 审计），限管理员访问；
 * 筛选栏目顺序（`待审队列` 置首）、64px 行高、申请人头像与信息块、版块紧凑徽章与「作品管理」视觉规范统一。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import AdminUserAvatar from '../AdminUserAvatar.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  fetchAdminForumModeratorApplications,
  handleAdminForumModeratorApplication,
  type AdminForumApplicationStatus,
  type AdminForumModeratorApplication
} from '../../../features/forum/api/admin'

const { t, locale } = useI18n()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()

const STATUS_FILTERS: ReadonlyArray<AdminForumApplicationStatus | 'ALL'> = ['PENDING', 'ALL', 'APPROVED', 'REJECTED']

const rows = ref<AdminForumModeratorApplication[]>([])
const pending = ref(false)
const saving = ref(false)
const status = ref<AdminForumApplicationStatus | 'ALL'>('PENDING')
const deciding = ref<{ target: AdminForumModeratorApplication, decision: 'approve' | 'reject' } | null>(null)
const note = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; pending.value = false; saving.value = false; deciding.value = null; note.value = ''
}, { flush: 'sync' })

const statusTabs = computed<AdminToolbarTab[]>(() => STATUS_FILTERS.map(key => ({
  key,
  label: t(`admin.forum.applications.filters.${key}`),
  badge: key === 'PENDING' ? navBadges.counts?.value.moderatorApplications : undefined
})))

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'applicant', label: t('admin.forum.applications.columns.applicant'), width: '13rem' },
  { key: 'board', label: t('admin.forum.applications.columns.board'), width: '9rem' },
  { key: 'reason', label: t('admin.forum.applications.columns.reason') },
  { key: 'status', label: t('admin.forum.applications.columns.status'), width: '7.5rem' },
  { key: 'createdAt', label: t('admin.forum.applications.columns.createdAt'), width: '10.5rem' },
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
    void navBadges.refresh()
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

watch(status, () => { void load() })
onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="space-y-3">
    <div class="admin-table-card">
      <AdminListToolbar
        :tabs="statusTabs"
        :active-key="status"
        :tabs-label="t('admin.forum.applications.statusFilterLabel')"
        :pending="pending"
        test-id="admin-forum-applications-toolbar"
        @update:active-key="status = $event as AdminForumApplicationStatus | 'ALL'"
      />

      <DataTable
        class="review-list-table"
        :columns="columns"
        :rows="rows"
        :loading="pending && !rows.length"
        :refreshing="pending && rows.length > 0"
        :empty-text="status === 'PENDING' ? t('admin.forum.applications.queueEmpty') : t('admin.forum.applications.empty')"
        :row-key="row => (row as AdminForumModeratorApplication).id"
        data-testid="admin-forum-applications-table"
      >
        <template #cell-applicant="{ row }">
          <NuxtLink
            v-if="(row as AdminForumModeratorApplication).userId"
            :to="`/admin/users/${(row as AdminForumModeratorApplication).userId}`"
            class="group inline-flex max-w-full min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-1 -ml-2.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]"
          >
            <AdminUserAvatar
              :src="(row as AdminForumModeratorApplication).avatarUrl"
              :name="(row as AdminForumModeratorApplication).displayName || `UID ${(row as AdminForumModeratorApplication).userId}`"
              size="sm"
            />
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">
                {{ (row as AdminForumModeratorApplication).displayName }}
              </p>
              <p class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                UID {{ (row as AdminForumModeratorApplication).userId }}
              </p>
            </div>
          </NuxtLink>
          <span v-else class="font-semibold">{{ (row as AdminForumModeratorApplication).displayName }}</span>
        </template>

        <template #cell-board="{ row }">
          <StatusBadge
            size="sm"
            tone="neutral"
            :label="(row as AdminForumModeratorApplication).boardName"
          />
        </template>

        <template #cell-reason="{ row }">
          <p class="line-clamp-2 text-sm text-[var(--md-sys-color-on-surface)]">
            {{ (row as AdminForumModeratorApplication).reason || '—' }}
          </p>
        </template>

        <template #cell-status="{ row }">
          <StatusBadge
            size="sm"
            :tone="(row as AdminForumModeratorApplication).status === 'PENDING'
              ? 'warning'
              : (row as AdminForumModeratorApplication).status === 'APPROVED'
                ? 'success'
                : 'danger'"
            :label="t(`admin.forum.applications.status.${(row as AdminForumModeratorApplication).status}`)"
          />
        </template>

        <template #cell-createdAt="{ row }">
          <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ formatDate((row as AdminForumModeratorApplication).createdAt) }}
          </span>
        </template>

        <template #cell-actions="{ row }">
          <div v-if="(row as AdminForumModeratorApplication).status === 'PENDING'" class="flex items-center justify-end gap-0.5">
            <md-text-button
              type="button"
              data-testid="admin-forum-application-approve"
              @click="openDecision(row as AdminForumModeratorApplication, 'approve')"
            >
              {{ t('admin.forum.applications.approve') }}
            </md-text-button>
            <md-text-button
              type="button"
              class="danger-action"
              data-testid="admin-forum-application-reject"
              @click="openDecision(row as AdminForumModeratorApplication, 'reject')"
            >
              {{ t('admin.forum.applications.reject') }}
            </md-text-button>
          </div>
          <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">—</span>
        </template>
      </DataTable>
    </div>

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
              :aria-label="t('admin.forum.applications.note')"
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

<style scoped>
@media (min-width: 768px) {
  :deep(.review-list-table tbody tr.ui-table__row > td) {
    height: 64px;
  }
}

.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
</style>
