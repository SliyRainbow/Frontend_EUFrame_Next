<script setup lang="ts">
/**
 * 论坛管理·帖子：状态筛选 + 标题搜索 + 审核（通过/驳回）+ 处置（置顶/精华/锁定/隐藏/恢复/删除）。
 * 待审帖行内提供审核操作，其余状态提供处置操作；请求统一使用 features/forum/api/forum-admin。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import AdminStatusBadge, { type AdminStatusTone } from '../AdminStatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope, type ScopedRequest } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  deleteAdminForumTopic,
  fetchAdminForumTopics,
  hideAdminForumTopic,
  moderateAdminForumTopic,
  restoreAdminForumTopic,
  reviewAdminForumTopic,
  type AdminForumTopicItem,
  type AdminForumTopicStatus
} from '../../../features/forum/api/admin'

const { t, locale } = useI18n()
const feedback = useFeedback()

const STATUS_FILTERS: Array<AdminForumTopicStatus | ''> = ['', 'PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN', 'DELETED']
/** tab 的 key 不能是空串（md-tabs 靠 key 匹配），全部用 'all' 表示 */
const ALL_KEY = 'all'

// 默认看全部：审核只是帖子管理的一个切面，不该是进页面的默认视角
const status = ref<AdminForumTopicStatus | ''>('')
const keyword = ref('')
const rows = ref<AdminForumTopicItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

/** 驳回弹层状态：目标行 + 原因输入 */
const rejecting = ref<AdminForumTopicItem | null>(null)
const rejectReason = ref('')
const confirmingTopic = ref<{ kind: 'hide' | 'delete'; row: AdminForumTopicItem } | null>(null)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, keyword.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; page.value = 1; totalPages.value = 0; totalElements.value = 0
  pending.value = false; loadFailed.value = false; busyId.value = null; rejecting.value = null; confirmingTopic.value = null; rejectReason.value = ''; keyword.value = ''
}, { flush: 'sync' })

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t('admin.forum.topics.columns.id'), width: '5rem' },
  { key: 'title', label: t('admin.forum.topics.columns.title') },
  { key: 'board', label: t('admin.forum.topics.columns.board'), width: '7.5rem' },
  { key: 'author', label: t('admin.forum.topics.columns.author'), width: '8.5rem' },
  { key: 'status', label: t('admin.forum.topics.columns.status'), width: '6.5rem' },
  { key: 'stats', label: t('admin.forum.topics.columns.stats'), width: '9.5rem' },
  { key: 'createdAt', label: t('admin.forum.topics.columns.createdAt'), width: '9.5rem' },
  { key: 'actions', label: t('admin.forum.topics.columns.actions'), align: 'right', width: '13rem' }
])

/**
 * silent=true 时不点亮整表 loading —— 行内处置后的回拉走这条路，
 * 否则每次操作整张表都会被骨架/spinner 顶掉再画回来，肉眼就是"闪一下"。
 */
async function load(nextPage = 1, silent = false) {
  const request = reads.begin(true)
  if (!silent) pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAdminForumTopics({
      status: status.value || undefined,
      keyword: keyword.value.trim() || undefined,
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

const statusTabs = computed<AdminToolbarTab[]>(() => STATUS_FILTERS.map(filter => ({
  key: filter || ALL_KEY,
  label: filter ? t(`admin.forum.topics.filters.${filter}`) : t('admin.forum.topics.filters.all')
})))
const activeStatusKey = computed(() => status.value || ALL_KEY)

function setStatus(next: AdminForumTopicStatus | '') {
  if (status.value === next) return
  status.value = next
  void load(1)
}

function pickStatus(key: string) {
  setStatus(key === ALL_KEY ? '' : key as AdminForumTopicStatus)
}

/** 搜索后回到第一页：留在第 5 页搜新词大概率是空列表 */
function search(next: string) {
  keyword.value = next
  void load(1)
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function withBusy(id: string, run: (request: ScopedRequest) => Promise<void>) {
  if (busyId.value) return
  const request = writes.begin()
  busyId.value = id
  void run(request)
    .catch(error => { if (request.current()) handleError(error) })
    .finally(() => { if (request.current()) busyId.value = null; request.finish() })
}

function approve(row: AdminForumTopicItem) {
  withBusy(row.id, async request => {
    await reviewAdminForumTopic(row.id, { action: 'approve' }, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.approveSuccess'))
    await load(page.value, true)
  })
}

function openReject(row: AdminForumTopicItem) {
  rejecting.value = row
  rejectReason.value = ''
}

function confirmReject() {
  const row = rejecting.value
  if (!row) return
  withBusy(row.id, async request => {
    await reviewAdminForumTopic(row.id, { action: 'reject', reason: rejectReason.value.trim() || undefined }, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.rejectSuccess'))
    if (rejecting.value === row) rejecting.value = null
    await load(page.value, true)
  })
}

/**
 * 属性类处置（置顶/精华/锁定）成功后就地改行，不整表回拉：
 * 图标状态立刻翻转，页面不闪，也不会因为排序变化让这一行跳走。
 */
function patchRow(id: string, patch: Partial<AdminForumTopicItem>) {
  const index = rows.value.findIndex(item => item.id === id)
  if (index >= 0) rows.value[index] = { ...rows.value[index]!, ...patch }
}

function togglePin(row: AdminForumTopicItem) {
  // 置顶三态轮转：NONE → BOARD → GLOBAL → NONE
  const next = row.pinnedScope === 'NONE' ? 'BOARD' : row.pinnedScope === 'BOARD' ? 'GLOBAL' : 'NONE'
  withBusy(row.id, async request => {
    await moderateAdminForumTopic(row.id, { pinnedScope: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { pinnedScope: next })
    feedback.success(t(`admin.forum.topics.pinned.${next}`))
  })
}

function toggleFeatured(row: AdminForumTopicItem) {
  const next = !row.featured
  withBusy(row.id, async request => {
    await moderateAdminForumTopic(row.id, { featured: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { featured: next })
    feedback.success(t(next ? 'admin.forum.topics.featuredOn' : 'admin.forum.topics.featuredOff'))
  })
}

function toggleLocked(row: AdminForumTopicItem) {
  const next = !row.locked
  withBusy(row.id, async request => {
    await moderateAdminForumTopic(row.id, { locked: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { locked: next })
    feedback.success(t(next ? 'admin.forum.topics.lockedOn' : 'admin.forum.topics.lockedOff'))
  })
}

function hide(row: AdminForumTopicItem) {
  withBusy(row.id, async request => {
    await hideAdminForumTopic(row.id, undefined, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.hideSuccess'))
    await load(page.value, true)
  })
}

function restore(row: AdminForumTopicItem) {
  withBusy(row.id, async request => {
    await restoreAdminForumTopic(row.id, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.restoreSuccess'))
    await load(page.value, true)
  })
}

function remove(row: AdminForumTopicItem) {
  withBusy(row.id, async request => {
    await deleteAdminForumTopic(row.id, undefined, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.deleteSuccess'))
    await load(page.value, true)
  })
}

function requestConfirmTopic(kind: 'hide' | 'delete', row: AdminForumTopicItem) {
  confirmingTopic.value = { kind, row }
}

function executeConfirmedTopic() {
  const target = confirmingTopic.value
  if (!target) return
  confirmingTopic.value = null
  if (target.kind === 'hide') hide(target.row)
  else remove(target.row)
}

function statusTone(value: AdminForumTopicStatus): AdminStatusTone {
  if (value === 'PUBLISHED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'REJECTED') return 'danger'
  return 'neutral'
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(d)
}

onMounted(() => { void load(1) })

defineExpose({ reload: () => load(page.value) })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="space-y-3">
    <AdminListToolbar
      :tabs="statusTabs"
      :active-key="activeStatusKey"
      :tabs-label="t('admin.forum.topics.filterLabel')"
      :count-label="t('admin.forum.topics.totalCount', { count: totalElements })"
      :pending="pending"
      searchable
      :search-value="keyword"
      :search-placeholder="t('admin.forum.topics.keywordPlaceholder')"
      test-id="admin-forum-topics-toolbar"
      @update:active-key="pickStatus"
      @update:search-value="keyword = $event"
      @search="search"
      @refresh="load(page)"
    />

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
      :empty-text="t('admin.forum.topics.empty')"
      data-testid="admin-forum-topics-table"
    >
      <template #cell-title="{ row }">
        <div class="flex min-w-0 items-center gap-2.5">
          <img
            v-if="(row as AdminForumTopicItem).coverImage"
            decoding="async"
            :src="(row as AdminForumTopicItem).coverImage"
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
            class="h-9 w-14 shrink-0 rounded object-cover"
          >
          <span v-else class="grid h-9 w-14 shrink-0 place-items-center rounded bg-[var(--md-sys-color-surface-container-high)]">
            <UIcon name="i-lucide-image-off" class="size-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
          </span>
          <div class="flex min-w-0 items-center gap-1.5">
            <AdminStatusBadge
              v-if="(row as AdminForumTopicItem).pinnedScope !== 'NONE'"
              size="sm"
              :tone="(row as AdminForumTopicItem).pinnedScope === 'GLOBAL' ? 'primary' : 'info'"
              :label="t(`admin.forum.topics.pinScopes.${(row as AdminForumTopicItem).pinnedScope}`)"
            />
            <UIcon v-if="(row as AdminForumTopicItem).featured" name="i-lucide-sparkles" class="size-3.5 shrink-0 text-[var(--md-custom-color-warning)]" />
            <UIcon v-if="(row as AdminForumTopicItem).locked" name="i-lucide-lock" class="size-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
            <!-- 标题即入口，省掉操作列里单独的"查看"按钮 -->
            <a
              :href="`/community/topic/${(row as AdminForumTopicItem).id}`"
              target="_blank"
              rel="noopener"
              class="group/topic inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-0.5 -ml-1.5 font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
            >
              <span class="truncate">{{ (row as AdminForumTopicItem).title }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-transform group-hover/topic:translate-x-0.5 group-hover/topic:-translate-y-0.5 group-hover/topic:text-[var(--md-sys-color-primary)]" />
            </a>
          </div>
        </div>
      </template>
      <template #cell-board="{ row }">{{ (row as AdminForumTopicItem).boardName }}</template>
      <template #cell-author="{ row }">
        <NuxtLink
          v-if="(row as AdminForumTopicItem).authorId"
          :to="`/admin/users/${(row as AdminForumTopicItem).authorId}`"
          class="admin-entity-chip"
        >
          <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />
          <span class="truncate">{{ (row as AdminForumTopicItem).authorName }}</span>
        </NuxtLink>
        <span v-else>{{ (row as AdminForumTopicItem).authorName }}</span>
      </template>
      <template #cell-status="{ row }">
        <AdminStatusBadge
          :tone="statusTone((row as AdminForumTopicItem).status)"
          :label="t(`admin.forum.topics.status.${(row as AdminForumTopicItem).status}`)"
        />
      </template>
      <template #cell-stats="{ row }">
        <span class="whitespace-nowrap text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.forum.topics.statsCell', { replies: (row as AdminForumTopicItem).replyCount, views: (row as AdminForumTopicItem).viewCount }) }}
        </span>
      </template>
      <template #cell-createdAt="{ row }">
        <span class="whitespace-nowrap text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ formatDate((row as AdminForumTopicItem).createdAt) }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-0.5">
          <template v-if="(row as AdminForumTopicItem).status === 'PENDING'">
            <md-text-button class="success-action" type="button" data-testid="admin-forum-approve" :disabled="busyId !== null" @click="approve(row as AdminForumTopicItem)">
              {{ t('admin.forum.topics.actions.approve') }}
            </md-text-button>
            <md-text-button class="danger-action" type="button" data-testid="admin-forum-reject" :disabled="busyId !== null" @click="openReject(row as AdminForumTopicItem)">
              {{ t('admin.forum.topics.actions.reject') }}
            </md-text-button>
          </template>
          <!-- 已发布帖的处置动作全是图标按钮：5 个文字按钮会把表格撑出横向滚动条 -->
          <template v-else-if="(row as AdminForumTopicItem).status === 'PUBLISHED'">
            <md-icon-button type="button" :disabled="busyId !== null" :title="t(`admin.forum.topics.pinScopes.${(row as AdminForumTopicItem).pinnedScope}`)" :aria-label="t('admin.forum.topics.actions.pin')" @click="togglePin(row as AdminForumTopicItem)">
              <UIcon name="i-lucide-pin" :class="(row as AdminForumTopicItem).pinnedScope === 'GLOBAL' ? 'text-[var(--md-sys-color-primary)]' : (row as AdminForumTopicItem).pinnedScope === 'BOARD' ? 'text-[var(--md-sys-color-tertiary)]' : ''" />
            </md-icon-button>
            <md-icon-button type="button" :disabled="busyId !== null" :title="t('admin.forum.topics.actions.feature')" :aria-label="t('admin.forum.topics.actions.feature')" @click="toggleFeatured(row as AdminForumTopicItem)">
              <UIcon name="i-lucide-sparkles" :class="(row as AdminForumTopicItem).featured ? 'text-[var(--md-custom-color-warning)]' : ''" />
            </md-icon-button>
            <md-icon-button type="button" :disabled="busyId !== null" :title="(row as AdminForumTopicItem).locked ? t('admin.forum.topics.actions.unlock') : t('admin.forum.topics.actions.lock')" :aria-label="t('admin.forum.topics.actions.lock')" @click="toggleLocked(row as AdminForumTopicItem)">
              <UIcon :name="(row as AdminForumTopicItem).locked ? 'i-lucide-lock' : 'i-lucide-lock-open'" />
            </md-icon-button>
            <md-icon-button class="warning-action" type="button" :disabled="busyId !== null" :title="t('admin.forum.topics.actions.hide')" :aria-label="t('admin.forum.topics.actions.hide')" @click="requestConfirmTopic('hide', row as AdminForumTopicItem)">
              <UIcon name="i-lucide-eye-off" />
            </md-icon-button>
            <md-icon-button class="danger-action" type="button" :disabled="busyId !== null" :title="t('admin.forum.topics.actions.delete')" :aria-label="t('admin.forum.topics.actions.delete')" @click="requestConfirmTopic('delete', row as AdminForumTopicItem)">
              <UIcon name="i-lucide-trash-2" />
            </md-icon-button>
          </template>
          <template v-else-if="(row as AdminForumTopicItem).status === 'HIDDEN' || (row as AdminForumTopicItem).status === 'DELETED'">
            <md-text-button class="success-action" type="button" data-testid="admin-forum-restore" :disabled="busyId !== null" @click="restore(row as AdminForumTopicItem)">
              {{ t('admin.forum.topics.actions.restore') }}
            </md-text-button>
            <md-text-button v-if="(row as AdminForumTopicItem).status === 'HIDDEN'" class="danger-action" type="button" :disabled="busyId !== null" @click="requestConfirmTopic('delete', row as AdminForumTopicItem)">
              {{ t('admin.forum.topics.actions.delete') }}
            </md-text-button>
          </template>
          <template v-else>
            <md-text-button class="danger-action" type="button" :disabled="busyId !== null" @click="requestConfirmTopic('delete', row as AdminForumTopicItem)">
              {{ t('admin.forum.topics.actions.delete') }}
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

    <ConfirmDialog
      :open="confirmingTopic !== null"
      :title="confirmingTopic?.kind === 'hide' ? t('admin.forum.topics.actions.hide') : t('admin.forum.topics.actions.delete')"
      :message="confirmingTopic?.row.title ?? ''"
      :confirm-label="confirmingTopic?.kind === 'hide' ? t('admin.forum.topics.actions.hide') : t('admin.forum.topics.actions.delete')"
      tone="danger"
      @close="confirmingTopic = null"
      @confirm="executeConfirmedTopic"
    />

    <!-- 驳回原因弹层 -->
    <ModalDialog
      :open="rejecting !== null"
      data-testid="admin-forum-reject-dialog"
      icon="i-lucide-circle-x"
      :title="t('admin.forum.topics.rejectTitle')"
      @close="rejecting = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead truncate">{{ rejecting?.title }}</p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.topics.rejectPlaceholder') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="rejectReason"
              data-testid="admin-forum-reject-reason"
              rows="3"
              :placeholder="t('admin.forum.topics.rejectPlaceholder')"
              maxlength="500"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="rejecting = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-reject-confirm"
          :disabled="busyId !== null"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmReject"
        >
          {{ t('admin.forum.topics.actions.reject') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
/* 语义色同时覆盖文字按钮与图标按钮：本列两种都在用。
   图标是 UIcon（currentColor 遮罩），所以还要设 color。 */
.success-action {
  --md-text-button-label-text-color: var(--md-custom-color-success);
  --md-text-button-hover-label-text-color: var(--md-custom-color-success);
  --md-text-button-pressed-label-text-color: var(--md-custom-color-success);
  --md-icon-button-icon-color: var(--md-custom-color-success);
  color: var(--md-custom-color-success);
}
.warning-action {
  --md-text-button-label-text-color: var(--md-sys-color-tertiary);
  --md-text-button-hover-label-text-color: var(--md-sys-color-tertiary);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-tertiary);
  --md-icon-button-icon-color: var(--md-sys-color-tertiary);
  color: var(--md-sys-color-tertiary);
}
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-icon-button-icon-color: var(--md-sys-color-error);
  color: var(--md-sys-color-error);
}

</style>
