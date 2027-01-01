<script setup lang="ts">
/** 论坛管理的帖子队列、目录和同页审核工作台。 */
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import type { StatusTone } from '../../ui/StatusBadge.vue'
import ReviewListTable, { type ReviewListEntry } from '../review/ReviewListTable.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope, type ScopedRequest } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { isValidId, routeParamId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safeUrl'
import { fetchForumTopic, type ForumTopicDetail } from '../../../features/forum/api/forum'
import {
  deleteAdminForumTopic,
  fetchAdminForumBoards,
  fetchAdminForumTopics,
  moderateAdminForumTopic,
  restoreAdminForumTopic,
  reviewAdminForumTopic,
  reviseAdminForumTopic,
  takeDownAdminForumTopic,
  type AdminForumBoard,
  type AdminForumTopicItem,
  type AdminForumTopicRevisionPayload,
  type AdminForumTopicStatus
} from '../../../features/forum/api/admin'

export type ForumTopicViewKey = 'PENDING' | 'all' | 'PUBLISHED' | 'REJECTED' | 'DELETED'

const VIEW_ORDER: readonly ForumTopicViewKey[] = [
  'PENDING',
  'all',
  'PUBLISHED',
  'REJECTED',
  'DELETED'
]

const AdminForumTopicWorkbench = defineAsyncComponent(() => import('./AdminForumTopicWorkbench.vue'))

const props = withDefaults(defineProps<{
  defaultView?: ForumTopicViewKey
  moderationOnly?: boolean
  showHeader?: boolean
}>(), {
  defaultView: 'PENDING',
  moderationOnly: false,
  showHeader: true
})

const emit = defineEmits<{
  'update:workspaceOpen': [open: boolean]
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()

const activeView = ref<ForumTopicViewKey>(props.moderationOnly ? 'PENDING' : props.defaultView)
const keyword = ref('')
const rows = ref<AdminForumTopicItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

const activeTopic = ref<AdminForumTopicItem | null>(null)
const boards = ref<AdminForumBoard[] | null>(null)
const currentBoard = computed(() => boards.value?.find(board => board.slug === activeTopic.value?.boardSlug))
const activeDetail = ref<ForumTopicDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref<string | null>(null)
const openedFromQueue = ref(false)
const workspaceDirection = ref<'forward' | 'back'>('forward')
const listScrollTop = ref(0)

const reasonModal = ref<{ kind: 'reject' | 'takeDown', row: AdminForumTopicItem } | null>(null)
const reasonText = ref('')
const confirmingDelete = ref<AdminForumTopicItem | null>(null)

const { sessionKey } = useAuthSession()
const statusParam = computed<AdminForumTopicStatus | undefined>(() =>
  activeView.value === 'all' ? undefined : activeView.value
)
const isQueueView = computed(() => activeView.value === 'PENDING')
const workspaceTransitionName = computed(() => `review-workspace-${workspaceDirection.value}`)
const showingWorkspace = computed(() => activeTopic.value !== null || detailLoading.value)
const queueRemaining = computed(() =>
  openedFromQueue.value && isQueueView.value ? totalElements.value : null
)

watch(showingWorkspace, open => emit('update:workspaceOpen', open), { immediate: true })

const reads = useRequestScope(() => JSON.stringify([sessionKey.value, activeView.value, keyword.value]))
const detailReads = useRequestScope(sessionKey)
const boardReads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
const transitions = useRequestScope(sessionKey)

watch(sessionKey, () => {
  boards.value = null
  rows.value = []; page.value = 1; totalPages.value = 0; totalElements.value = 0
  pending.value = false; loadFailed.value = false; busyId.value = null
  activeTopic.value = null; activeDetail.value = null; detailLoading.value = false; detailError.value = null
  openedFromQueue.value = false; reasonModal.value = null; confirmingDelete.value = null
  reasonText.value = ''; keyword.value = ''
}, { flush: 'sync' })

const entries = computed(() => rows.value.map(toReviewEntry))

const statusTabs = computed<AdminToolbarTab[]>(() => {
  const views = props.moderationOnly ? (['PENDING'] as const) : VIEW_ORDER
  return views.map(view => ({
    key: view,
    label: t(`admin.forum.topics.filters.${view}`),
    badge: view === 'PENDING' ? navBadges.counts?.value.forumTopics : undefined
  }))
})

function contentScroller(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.querySelector<HTMLElement>('[data-testid="app-content"]')
}

async function afterWorkspaceEnter() {
  await nextTick()
  const scroller = contentScroller()
  if (scroller) {
    scroller.scrollTop = workspaceDirection.value === 'back' ? listScrollTop.value : 0
  }
}

function hydrateTopicFromDetail(detail: ForumTopicDetail, existing?: AdminForumTopicItem | null): AdminForumTopicItem {
  const normalizedStatus: AdminForumTopicStatus = detail.status === 'DRAFT' ? 'PENDING' : detail.status
  return {
    id: detail.id,
    title: detail.title,
    coverImage: safeImageUrl(detail.coverImage),
    boardSlug: detail.boardSlug,
    boardName: detail.boardName,
    authorId: detail.author.id,
    authorName: detail.author.displayName,
    type: detail.type,
    status: normalizedStatus,
    pinnedScope: detail.pinnedScope,
    featured: detail.featured,
    locked: detail.locked,
    viewCount: detail.viewCount,
    replyCount: detail.replyCount,
    createdAt: detail.createdAt,
    lastReplyAt: existing?.lastReplyAt ?? ''
  }
}

async function loadTopicDetail(topicId: string, baseItem: AdminForumTopicItem | null = activeTopic.value) {
  const request = detailReads.begin(true)
  detailLoading.value = true
  detailError.value = null
  try {
    const fetched = await fetchForumTopic(topicId, { signal: request.signal })
    if (!request.current()) return
    activeDetail.value = fetched
    activeTopic.value = hydrateTopicFromDetail(fetched, baseItem)
  } catch (err) {
    if (!request.current()) return
    if (!baseItem) {
      workspaceDirection.value = 'back'
      handleError(err)
      return
    }
    if (err instanceof ApiError) err.silent = true
    detailError.value = err instanceof Error ? err.message : t('admin.common.operationFailed')
  } finally {
    if (request.current()) detailLoading.value = false
    request.finish()
  }
}

async function loadBoardDirectory() {
  if (boards.value) return
  const request = boardReads.begin(true)
  try {
    const result = await fetchAdminForumBoards({ signal: request.signal })
    if (request.current()) boards.value = result
  } catch (error) {
    // 目录只补充图标和分类，不阻塞帖子审阅。
    if (error instanceof ApiError) error.silent = true
  } finally {
    request.finish()
  }
}

async function openTopic(target: AdminForumTopicItem | string, fromQueue: boolean) {
  void loadBoardDirectory()
  transitions.invalidate()
  workspaceDirection.value = 'forward'
  if (!showingWorkspace.value) {
    listScrollTop.value = contentScroller()?.scrollTop ?? 0
  }
  openedFromQueue.value = fromQueue

  const item = typeof target === 'string'
    ? rows.value.find(row => row.id === target) ?? null
    : target
  const topicId = typeof target === 'string' ? target : target.id

  activeTopic.value = item
  activeDetail.value = null
  detailError.value = null

  if (item?.status === 'DELETED') {
    detailReads.invalidate()
    detailLoading.value = false
    return
  }

  await loadTopicDetail(topicId, item)
}

function closeTopic() {
  transitions.invalidate()
  detailReads.invalidate()
  reasonModal.value = null
  confirmingDelete.value = null
  workspaceDirection.value = 'back'
  activeTopic.value = null
  activeDetail.value = null
  detailLoading.value = false
  detailError.value = null
  if (route.query.review && router?.replace) {
    void router.replace({ query: { ...route.query, review: undefined } })
  }
}

async function load(nextPage = 1, silent = false) {
  const request = reads.begin(true)
  if (!silent) pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAdminForumTopics({
      status: statusParam.value,
      keyword: isQueueView.value ? undefined : (keyword.value.trim() || undefined),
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

async function reloadQueueAndFindNext(processedId: string): Promise<AdminForumTopicItem | null> {
  await load(page.value, true)
  if (!isQueueView.value) return null
  if (!rows.value.length && page.value > 1) {
    await load(page.value - 1, true)
  }
  return rows.value.find(item => item.id !== processedId) ?? null
}

async function afterDecision(processedId: string) {
  void navBadges.refresh()
  const request = transitions.begin(true)
  try {
    if (openedFromQueue.value && isQueueView.value) {
      const next = await reloadQueueAndFindNext(processedId)
      if (!request.current()) return
      if (next) {
        await openTopic(next, true)
        return
      }
    }
    if (!request.current()) return
    closeTopic()
    await load(page.value, true)
  } finally {
    request.finish()
  }
}

watch(() => props.defaultView, (next) => {
  if (!props.moderationOnly && next !== activeView.value) {
    activeView.value = next
    void load(1)
  }
})

function pickView(key: string) {
  if (props.moderationOnly) return
  const next = (VIEW_ORDER as readonly string[]).includes(key) ? (key as ForumTopicViewKey) : 'PENDING'
  if (activeView.value === next) return
  activeView.value = next
  if (router?.replace) {
    void router.replace({
      query: {
        ...route.query,
        view: next === 'PENDING' ? undefined : next,
        status: undefined
      }
    })
  }
  void load(1)
}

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
    .catch((error) => { if (request.current()) handleError(error) })
    .finally(() => { if (request.current()) busyId.value = null; request.finish() })
}

function patchRow(id: string, patch: Partial<AdminForumTopicItem>) {
  const index = rows.value.findIndex(item => item.id === id)
  if (index >= 0) {
    rows.value[index] = { ...rows.value[index]!, ...patch }
  }
  if (activeTopic.value?.id === id) {
    activeTopic.value = { ...activeTopic.value, ...patch }
  }
  if (activeDetail.value?.id === id) {
    activeDetail.value = {
      ...activeDetail.value,
      ...(patch.pinnedScope !== undefined ? { pinnedScope: patch.pinnedScope } : {}),
      ...(patch.featured !== undefined ? { featured: patch.featured } : {}),
      ...(patch.locked !== undefined ? { locked: patch.locked } : {})
    }
  }
}

function approve(row: AdminForumTopicItem) {
  withBusy(row.id, async (request) => {
    await reviewAdminForumTopic(row.id, { action: 'approve' }, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.approveSuccess'))
    await afterDecision(row.id)
  })
}

function openReasonModal(kind: 'reject' | 'takeDown', row: AdminForumTopicItem) {
  reasonModal.value = { kind, row }
  reasonText.value = ''
}

function confirmReasonModal() {
  const modal = reasonModal.value
  if (!modal) return
  const trimmed = reasonText.value.trim()
  if (modal.kind === 'takeDown' && !trimmed) return

  withBusy(modal.row.id, async (request) => {
    if (modal.kind === 'reject') {
      await reviewAdminForumTopic(modal.row.id, { action: 'reject', reason: trimmed || undefined }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.topics.rejectSuccess'))
      if (reasonModal.value === modal) reasonModal.value = null
      await afterDecision(modal.row.id)
      return
    }
    await takeDownAdminForumTopic(modal.row.id, trimmed, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.takeDownSuccess'))
    if (reasonModal.value === modal) reasonModal.value = null
    void navBadges.refresh()
    closeTopic()
    await load(page.value, true)
  })
}

function revise(payload: AdminForumTopicRevisionPayload, done: () => void) {
  const current = activeTopic.value
  if (!current) return
  withBusy(current.id, async (request) => {
    await reviseAdminForumTopic(current.id, payload, { signal: request.signal })
    if (!request.current()) return
    done()
    feedback.success(t('admin.forum.topics.reviseSuccess'))
    await Promise.all([loadTopicDetail(current.id, current), load(page.value, true)])
  })
}

function togglePin(row: AdminForumTopicItem) {
  const next = row.pinnedScope === 'NONE' ? 'BOARD' : row.pinnedScope === 'BOARD' ? 'GLOBAL' : 'NONE'
  withBusy(row.id, async (request) => {
    await moderateAdminForumTopic(row.id, { pinnedScope: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { pinnedScope: next })
    feedback.success(t(`admin.forum.topics.pinned.${next}`))
  })
}

function toggleFeatured(row: AdminForumTopicItem) {
  const next = !row.featured
  withBusy(row.id, async (request) => {
    await moderateAdminForumTopic(row.id, { featured: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { featured: next })
    feedback.success(t(next ? 'admin.forum.topics.featuredOn' : 'admin.forum.topics.featuredOff'))
  })
}

function toggleLocked(row: AdminForumTopicItem) {
  const next = !row.locked
  withBusy(row.id, async (request) => {
    await moderateAdminForumTopic(row.id, { locked: next }, { signal: request.signal })
    if (!request.current()) return
    patchRow(row.id, { locked: next })
    feedback.success(t(next ? 'admin.forum.topics.lockedOn' : 'admin.forum.topics.lockedOff'))
  })
}

function restore(row: AdminForumTopicItem) {
  withBusy(row.id, async (request) => {
    await restoreAdminForumTopic(row.id, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.restoreSuccess'))
    void navBadges.refresh()
    closeTopic()
    await load(page.value, true)
  })
}

function remove(row: AdminForumTopicItem) {
  withBusy(row.id, async (request) => {
    await deleteAdminForumTopic(row.id, undefined, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.topics.deleteSuccess'))
    void navBadges.refresh()
    closeTopic()
    await load(page.value, true)
  })
}

function executeConfirmedDelete() {
  const target = confirmingDelete.value
  if (!target) return
  confirmingDelete.value = null
  remove(target)
}

function statusTone(value: AdminForumTopicStatus): StatusTone {
  if (value === 'PUBLISHED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'REJECTED') return 'danger'
  return 'neutral'
}

function toReviewEntry(topic: AdminForumTopicItem): ReviewListEntry {
  const queued = isQueueView.value
  const flags: ReviewListEntry['flags'] = []
  if (!queued) {
    if (topic.pinnedScope !== 'NONE') {
      flags.push({ label: t(`admin.forum.topics.pinScopes.${topic.pinnedScope}`), tone: 'info' })
    }
    if (topic.featured) flags.push({ label: t('admin.forum.topics.actions.featuredBadge'), tone: 'warning' })
    if (topic.locked) flags.push({ label: t('admin.forum.topics.actions.lockedBadge'), tone: 'neutral' })
  }
  return {
    id: topic.id,
    title: topic.title,
    coverUrl: topic.coverImage,
    summary: queued ? null : t('admin.forum.topics.statsCell', { replies: topic.replyCount, views: topic.viewCount }),
    flags,
    category: topic.boardName,
    status: queued
      ? { label: t(`admin.forum.topics.drawer.types.${topic.type}`), tone: topic.type === 'QUESTION' ? 'info' : 'warning' }
      : { label: t(`admin.forum.topics.status.${topic.status}`), tone: statusTone(topic.status) },
    authorId: topic.authorId,
    authorName: topic.authorName,
    authorDetail: topic.authorId ? `UID ${topic.authorId}` : undefined,
    date: topic.createdAt,
    actionTestId: 'admin-forum-preview'
  }
}

onMounted(() => {
  void load(1)
  const requested = routeParamId(route.query.review as string | string[] | undefined)
  if (isValidId(requested)) {
    void openTopic(requested, false)
  }
})

defineExpose({ reload: () => load(page.value) })
</script>

<template>
  <div>
    <Transition :name="workspaceTransitionName" mode="out-in" @after-enter="afterWorkspaceEnter">
      <div v-if="!showingWorkspace" key="forum-list" class="review-workspace-pane sm:space-y-4">
        <PageHeader
          v-if="showHeader"
          class="max-sm:sr-only"
          icon="i-lucide-messages-square"
          :title="t('admin.forum.title')"
          :description="t('admin.forum.description')"
        />

        <div class="admin-table-card">
          <AdminListToolbar
            :tabs="statusTabs"
            :active-key="activeView"
            :tabs-label="t('admin.forum.topics.filterLabel')"
            :pending="pending"
            :searchable="!isQueueView"
            :search-value="keyword"
            :search-placeholder="t('admin.forum.topics.keywordPlaceholder')"
            test-id="admin-forum-topics-toolbar"
            @update:active-key="pickView"
            @update:search-value="keyword = $event"
            @search="search"
          />

          <LoadErrorState
            v-if="loadFailed && !rows.length"
            compact
            :message="t('admin.common.operationFailed')"
            :pending="pending"
            @retry="load(page)"
          />

          <ReviewListTable
            v-else
            data-testid="admin-forum-topics-table"
            :rows="entries"
            :pending="pending"
            :disabled="busyId !== null"
            :queue="isQueueView"
            :category-label="t('admin.forum.topics.columns.board')"
            :status-label="t(isQueueView ? 'admin.forum.topics.columns.type' : 'admin.forum.topics.columns.status')"
            :date-label="t(isQueueView ? 'admin.forum.topics.columns.submittedAt' : 'admin.forum.topics.columns.createdAt')"
            :empty-text="t(isQueueView ? 'admin.forum.topics.queueEmpty' : 'admin.forum.topics.empty')"
            @open="openTopic($event, isQueueView)"
          />

          <PaginationBar
            v-if="totalPages > 1"
            :current="page"
            :total-pages="totalPages"
            :total-elements="totalElements"
            :disabled="pending"
            @change="load($event)"
          />
        </div>
      </div>

      <div v-else key="forum-workbench" class="review-workspace-pane pb-8">
        <div
          v-if="!activeTopic"
          class="admin-surface-card grid min-h-[60dvh] place-items-center text-[var(--md-sys-color-on-surface-variant)]"
        >
          <div class="text-center">
            <md-circular-progress indeterminate />
            <p class="mt-3 text-sm">
              {{ t('admin.forum.topics.workbench.loadingDetail') }}
            </p>
          </div>
        </div>
        <AdminForumTopicWorkbench
          v-else
          :topic="activeTopic"
          :board="currentBoard"
          :detail="activeDetail"
          :loading="detailLoading"
          :error="detailError"
          :busy="busyId !== null"
          :queue-remaining="queueRemaining"
          @close="closeTopic"
          @retry="loadTopicDetail(activeTopic.id, activeTopic)"
          @approve="approve"
          @reject="openReasonModal('reject', $event)"
          @revise="revise"
          @toggle-pin="togglePin"
          @toggle-featured="toggleFeatured"
          @toggle-locked="toggleLocked"
          @take-down="openReasonModal('takeDown', $event)"
          @restore="restore"
          @delete="confirmingDelete = $event"
        />
      </div>
    </Transition>

    <ConfirmDialog
      :open="confirmingDelete !== null"
      :title="t('admin.forum.topics.actions.delete')"
      :message="confirmingDelete?.title ?? ''"
      :confirm-label="t('admin.forum.topics.actions.delete')"
      tone="danger"
      @close="confirmingDelete = null"
      @confirm="executeConfirmedDelete"
    />

    <ModalDialog
      :open="reasonModal !== null"
      data-testid="admin-forum-reason-dialog"
      :icon="reasonModal?.kind === 'takeDown' ? 'i-lucide-archive-restore' : 'i-lucide-circle-x'"
      :title="reasonModal?.kind === 'takeDown' ? t('admin.forum.topics.takeDownTitle') : t('admin.forum.topics.rejectTitle')"
      @close="reasonModal = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ reasonModal?.kind === 'takeDown'
            ? t('admin.forum.topics.takeDownHint', { title: reasonModal.row.title })
            : reasonModal?.row.title }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">
            {{ reasonModal?.kind === 'takeDown' ? t('admin.forum.topics.takeDownPlaceholder') : t('admin.forum.topics.rejectPlaceholder') }}
          </span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="reasonText"
              data-testid="admin-forum-reason-input"
              rows="3"
              :placeholder="reasonModal?.kind === 'takeDown' ? t('admin.forum.topics.takeDownPlaceholder') : t('admin.forum.topics.rejectPlaceholder')"
              maxlength="500"
              class="ui-dialog-field__input"
              :aria-label="reasonModal?.kind === 'takeDown' ? t('admin.forum.topics.takeDownPlaceholder') : t('admin.forum.topics.rejectPlaceholder')"
            />
          </label>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="reasonModal = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-reason-confirm"
          :disabled="busyId !== null || (reasonModal?.kind === 'takeDown' && !reasonText.trim())"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmReasonModal"
        >
          {{ reasonModal?.kind === 'takeDown' ? t('admin.forum.topics.takeDownConfirm') : t('admin.forum.topics.actions.reject') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.review-workspace-pane {
  transform-origin: center top;
}
.review-workspace-forward-enter-active,
.review-workspace-back-enter-active {
  transition: opacity 320ms cubic-bezier(0.05, 0.7, 0.1, 1), transform 320ms cubic-bezier(0.05, 0.7, 0.1, 1);
}
.review-workspace-forward-leave-active,
.review-workspace-back-leave-active {
  transition: opacity 140ms cubic-bezier(0.3, 0, 0.8, 0.15), transform 140ms cubic-bezier(0.3, 0, 0.8, 0.15);
}
.review-workspace-forward-enter-from {
  opacity: 0;
  transform: translateX(28px) scale(0.992);
}
.review-workspace-forward-leave-to {
  opacity: 0;
  transform: translateX(-14px) scale(0.996);
}
.review-workspace-back-enter-from {
  opacity: 0;
  transform: translateX(-20px) scale(0.996);
}
.review-workspace-back-leave-to {
  opacity: 0;
  transform: translateX(28px) scale(0.992);
}
@media (prefers-reduced-motion: reduce) {
  .review-workspace-forward-enter-active,
  .review-workspace-back-enter-active,
  .review-workspace-forward-leave-active,
  .review-workspace-back-leave-active {
    transition: none;
  }
}
</style>
