<script setup lang="ts">
/**
 * 内容审核与管理：待审队列（新投稿与修订稿，先提交的在前）与全部作品；点开一篇进审核台。
 * 从队列里处理完一篇（通过或驳回）自动打开下一篇；?review=作品ID 直接打开那一篇（仪表盘的待办由此进来）。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ReviewReasonDialog from '../../../components/admin/review/ReviewReasonDialog.vue'
import ReviewWorkbench from '../../../components/admin/review/ReviewWorkbench.vue'
import EditorRecommendationDialog from '../../../components/admin/review/EditorRecommendationDialog.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import { ADMIN_CONTENT_VIEWS, useAdminContentList, type AdminContentView } from '../../../composables/admin/useAdminContentList'
import { useReviewWorkbench } from '../../../composables/admin/useReviewWorkbench'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import type { ModeratorRevisionPayload } from '../../../features/content/api/content-review'
import {
  reviewedArticle,
  type AdminContentItem,
  type ContentReviewDetail,
  type ModerationAction,
  type ModerationReason,
  type ReviewQueueItem
} from '../../../features/content/model/content-review'
import { ApiError } from '../../../services/http'
import { isValidId, routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const PAGE = 'admin.content'
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const list = useAdminContentList()
const desk = useReviewWorkbench()
const feedback = useFeedback()
const { sessionKey } = useAuthSession()
const transitions = useRequestScope(sessionKey)

useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

/** 正在填原因的处置；note 是审核台上写的内部备注 */
const moderation = ref<{ action: ModerationAction, note?: string } | null>(null)
const editorialArticle = ref<{ id: string; title: string } | null>(null)
watch(sessionKey, () => { moderation.value = null; editorialArticle.value = null }, { flush: 'sync' })
/** 这一篇是从待审队列打开的：处理完自动打开下一篇 */
const openedFromQueue = ref(false)
const workspaceDirection = ref<'forward' | 'back'>('forward')
const listScrollTop = ref(0)
const workspaceTransitionName = computed(() => `review-workspace-${workspaceDirection.value}`)
const showingWorkspace = computed(() => desk.detail.value !== null || desk.loading.value)

const tabs = computed<AdminToolbarTab[]>(() => ADMIN_CONTENT_VIEWS.map(view => ({ key: view, label: t(`${PAGE}.views.${view}`) })))
const queueColumns = computed<AdminTableColumn[]>(() => [
  { key: 'title', label: t(`${PAGE}.columns.title`) },
  { key: 'type', label: t(`${PAGE}.columns.type`), width: '6rem' },
  { key: 'subject', label: t(`${PAGE}.columns.subject`), width: '7rem' },
  { key: 'author', label: t(`${PAGE}.columns.author`), width: '11rem' },
  { key: 'submittedAt', label: t(`${PAGE}.columns.submittedAt`), width: '10rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), align: 'right', width: '7rem' }
])
const workColumns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t(`${PAGE}.columns.id`), width: '5rem' },
  { key: 'title', label: t(`${PAGE}.columns.title`) },
  { key: 'type', label: t(`${PAGE}.columns.type`), width: '6rem' },
  { key: 'author', label: t(`${PAGE}.columns.author`), width: '11rem' },
  { key: 'status', label: t(`${PAGE}.columns.status`), width: '9rem' },
  { key: 'updatedAt', label: t(`${PAGE}.columns.updatedAt`), width: '10rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), align: 'right', width: '7rem' }
])
const queueRemaining = computed(() => openedFromQueue.value && list.view.value === 'queue' ? list.totalElements.value : null)
const moderationSubject = computed(() => desk.detail.value ? reviewedArticle(desk.detail.value).title : '')

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function statusTone(status: AdminContentItem['status']): string {
  if (status === 'PUBLISHED') return 'published'
  if (status === 'REJECTED') return 'rejected'
  if (status === 'IN_REVIEW') return 'pending'
  return 'draft'
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function reload() {
  try { await list.load() } catch (error) { handleError(error) }
}

function onView(key: string) {
  list.setView(key as AdminContentView).catch(handleError)
}

function onSearch(keyword: string) {
  list.search(keyword).catch(handleError)
}

function onPageChange(page: number) {
  list.goToPage(page).catch(handleError)
}

function contentScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="app-content"]')
}

async function openReview(id: string, fromQueue: boolean) {
  transitions.invalidate()
  workspaceDirection.value = 'forward'
  if (!showingWorkspace.value) listScrollTop.value = contentScroller()?.scrollTop ?? 0
  openedFromQueue.value = fromQueue
  try {
    await desk.open(id)
  } catch (error) {
    workspaceDirection.value = 'back'
    handleError(error)
  }
}

function closeReview() {
  transitions.invalidate()
  moderation.value = null
  workspaceDirection.value = 'back'
  desk.close()
  if (route.query.review) void router.replace({ query: { ...route.query, review: undefined } })
}

async function afterWorkspaceEnter() {
  await nextTick()
  const scroller = contentScroller()
  if (scroller) scroller.scrollTop = workspaceDirection.value === 'back' ? listScrollTop.value : 0
}

/**
 * 通过、驳回之后：从队列打开的就接着打开队列里的下一篇（队列空了回到列表，列表显示已清空），
 * 否则回到列表。
 */
async function afterDecision(done: ContentReviewDetail) {
  const request = transitions.begin(true)
  try {
    if (openedFromQueue.value && list.view.value === 'queue') {
      const next = await list.reloadQueueAndFindNext(done.id)
      if (!request.current()) return
      if (next) {
        await openReview(next.id, true)
        return
      }
    }
    if (!request.current()) return
    closeReview()
    await reload()
  } finally { request.finish() }
}

async function approve(note?: string) {
  try {
    const done = await desk.approve(note)
    if (!done) return
    feedback.success(t(`${PAGE}.feedback.${done.pending === 'REVISION' ? 'revisionApproved' : 'approved'}`, { title: reviewedArticle(done).title }))
    await afterDecision(done)
  } catch (error) { handleError(error) }
}

function startModeration(action: ModerationAction, note?: string) {
  moderation.value = { action, note }
}

async function confirmModeration(reason: ModerationReason) {
  const requested = moderation.value
  if (!requested) return
  try {
    const done = await desk.moderate(requested.action, reason, requested.note)
    if (!done) return
    moderation.value = null
    const title = reviewedArticle(done).title
    if (requested.action === 'reject') {
      feedback.success(t(`${PAGE}.feedback.${done.pending === 'REVISION' ? 'revisionRejected' : 'rejected'}`, { title }))
      await afterDecision(done)
      return
    }
    feedback.success(t(`${PAGE}.feedback.${requested.action === 'takeDown' ? 'takenDown' : 'deleted'}`, { title }))
    closeReview()
    await reload()
  } catch (error) { handleError(error) }
}

async function revise(payload: ModeratorRevisionPayload) {
  try {
    const revised = await desk.revise(payload)
    if (!revised) return
    feedback.success(t(`${PAGE}.feedback.revised`))
    await reload()
  } catch (error) { handleError(error) }
}

onMounted(() => {
  void reload()
  const requested = routeParamId(route.query.review as string | string[] | undefined)
  if (isValidId(requested)) void openReview(requested, false)
})
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-content-page" class="space-y-5">
    <Transition :name="workspaceTransitionName" mode="out-in" @after-enter="afterWorkspaceEnter">
      <div v-if="!showingWorkspace" key="review-list" class="review-workspace-pane space-y-5">
        <PageHeader icon="i-lucide-file-check" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

        <AdminListToolbar
          :tabs="tabs"
          :active-key="list.view.value"
          :tabs-label="t(`${PAGE}.filterLabel`)"
          :count-label="t(`${PAGE}.totalCount.${list.view.value === 'queue' ? 'queue' : 'works'}`, { count: list.totalElements.value })"
          :pending="list.pending.value"
          :searchable="list.view.value !== 'queue'"
          :search-value="list.keyword.value"
          :search-placeholder="t(`${PAGE}.keywordPlaceholder`)"
          test-id="admin-content-toolbar"
          @update:active-key="onView"
          @update:search-value="list.keyword.value = $event"
          @search="onSearch"
          @refresh="reload"
        />

        <DataTable
          v-if="list.view.value === 'queue'" data-testid="admin-review-queue" class="review-list-table" :columns="queueColumns"
          :rows="list.queueItems.value" :loading="list.pending.value && !list.queueItems.value.length"
          :empty-text="t(`${PAGE}.queueEmpty`)" :row-key="row => (row as ReviewQueueItem).id"
        >
          <template #cell-title="{ row }">
            <div class="flex min-w-[280px] items-center gap-3 py-2">
              <div class="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]">
                <img v-if="(row as ReviewQueueItem).coverUrl" :src="(row as ReviewQueueItem).coverUrl!" alt="" loading="lazy" decoding="async" class="size-full object-cover">
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]"><UIcon name="i-lucide-image-off" class="size-5" /></div>
              </div>
              <p class="line-clamp-2 font-semibold">{{ (row as ReviewQueueItem).title || t(`${PAGE}.untitled`) }}</p>
            </div>
          </template>
          <template #cell-type="{ row }"><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.types.${(row as ReviewQueueItem).type}.label`) }}</span></template>
          <template #cell-subject="{ row }">
            <span :class="['review-status', (row as ReviewQueueItem).subject === 'REVISION' ? 'review-status--revision' : 'review-status--pending']" :data-testid="`queue-subject-${(row as ReviewQueueItem).id}`">
              <i />{{ t(`${PAGE}.subject.${(row as ReviewQueueItem).subject}`) }}
            </span>
          </template>
          <template #cell-author="{ row }">
            <p class="truncate text-sm font-semibold">{{ (row as ReviewQueueItem).authorNickname || (row as ReviewQueueItem).authorUsername }}</p>
            <p class="truncate text-xs text-[var(--md-sys-color-primary)]">@{{ (row as ReviewQueueItem).authorUsername }}</p>
          </template>
          <template #cell-submittedAt="{ row }">{{ formatDate((row as ReviewQueueItem).submittedAt) }}</template>
          <template #cell-actions="{ row }">
            <md-text-button trailing-icon :data-testid="`queue-open-${(row as ReviewQueueItem).id}`" @click="openReview((row as ReviewQueueItem).id, true)">
              {{ t(`${PAGE}.actions.review`) }}<UIcon slot="icon" name="i-lucide-chevron-right" />
            </md-text-button>
          </template>
        </DataTable>

        <DataTable
          v-else data-testid="admin-content-works" class="review-list-table" :columns="workColumns"
          :rows="list.workItems.value" :loading="list.pending.value && !list.workItems.value.length"
          :empty-text="t('admin.common.empty')" :row-key="row => (row as AdminContentItem).id"
        >
          <template #cell-title="{ row }">
            <div class="flex min-w-[280px] items-center gap-3 py-2">
              <div class="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]">
                <img v-if="(row as AdminContentItem).coverUrl" :src="(row as AdminContentItem).coverUrl!" alt="" loading="lazy" decoding="async" class="size-full object-cover">
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]"><UIcon name="i-lucide-image-off" class="size-5" /></div>
              </div>
              <div class="min-w-0">
                <p class="line-clamp-1 font-semibold">{{ (row as AdminContentItem).title || t(`${PAGE}.untitled`) }}</p>
                <p class="mt-1 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ (row as AdminContentItem).summary || t(`${PAGE}.noSummary`) }}</p>
              </div>
            </div>
          </template>
          <template #cell-type="{ row }"><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.types.${(row as AdminContentItem).type}.label`) }}</span></template>
          <template #cell-author="{ row }">
            <p class="truncate text-sm font-semibold">{{ (row as AdminContentItem).authorNickname || (row as AdminContentItem).authorUsername }}</p>
            <p class="truncate text-xs text-[var(--md-sys-color-primary)]">@{{ (row as AdminContentItem).authorUsername }}</p>
          </template>
          <template #cell-status="{ row }">
            <span :class="['review-status', `review-status--${statusTone((row as AdminContentItem).status)}`]"><i />{{ t(`creator.status.${(row as AdminContentItem).status}`) }}</span>
            <span v-if="(row as AdminContentItem).revisionStatus" class="mt-1 block text-xs text-[var(--md-sys-color-on-surface-variant)]" :data-testid="`work-revision-${(row as AdminContentItem).id}`">
              {{ t(`${PAGE}.revisionStatus.${(row as AdminContentItem).revisionStatus}`) }}
            </span>
          </template>
          <template #cell-updatedAt="{ row }">{{ formatDate((row as AdminContentItem).updatedAt) }}</template>
          <template #cell-actions="{ row }">
            <div class="inline-flex items-center">
            <IconButton :data-testid="`work-recommendation-${(row as AdminContentItem).id}`" :label="t(`${PAGE}.editorRecommendation.title`)" icon="i-lucide-message-square-heart" @click="editorialArticle = { id: (row as AdminContentItem).id, title: (row as AdminContentItem).title }" />
            <md-text-button trailing-icon :data-testid="`work-open-${(row as AdminContentItem).id}`" @click="openReview((row as AdminContentItem).id, false)">
              {{ t(`${PAGE}.actions.open`) }}<UIcon slot="icon" name="i-lucide-chevron-right" />
            </md-text-button>
            </div>
          </template>
        </DataTable>

        <PaginationBar :current="list.currentPage.value" :total-pages="list.totalPages.value" :total-elements="list.totalElements.value" :disabled="list.pending.value" @change="onPageChange" />
      </div>

      <div v-else key="review-detail" class="review-workspace-pane min-h-[calc(100dvh-8rem)] overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface)]">
        <div v-if="!desk.detail.value" class="grid min-h-[calc(100dvh-8rem)] place-items-center text-[var(--md-sys-color-on-surface-variant)]">
          <div class="text-center"><md-circular-progress indeterminate /><p class="mt-3">{{ t(`${PAGE}.loadingDetail`) }}</p></div>
        </div>
        <ReviewWorkbench
          v-else class="h-[calc(100dvh-8rem)] min-h-[720px] w-full" :detail="desk.detail.value" :busy="desk.busy.value || desk.loading.value"
          :queue-remaining="queueRemaining" @close="closeReview" @approve="approve" @moderate="startModeration" @revise="revise"
        />
      </div>
    </Transition>

    <ReviewReasonDialog
      :action="moderation?.action ?? null" :subject-title="moderationSubject" :revision="desk.detail.value?.pending === 'REVISION'"
      :busy="desk.busy.value" @confirm="confirmModeration" @close="moderation = null"
    />
    <EditorRecommendationDialog :article="editorialArticle" @close="editorialArticle = null" @saved="reload" />
  </section>
</template>

<style scoped>
.review-list-table { margin-top:-1px; }
.review-workspace-pane { transform-origin:center top; will-change:opacity,transform; }
.review-workspace-forward-enter-active,.review-workspace-back-enter-active { transition:opacity 320ms cubic-bezier(.05,.7,.1,1),transform 320ms cubic-bezier(.05,.7,.1,1); }
.review-workspace-forward-leave-active,.review-workspace-back-leave-active { transition:opacity 140ms cubic-bezier(.3,0,.8,.15),transform 140ms cubic-bezier(.3,0,.8,.15); }
.review-workspace-forward-enter-from { opacity:0; transform:translateX(28px) scale(.992); }
.review-workspace-forward-leave-to { opacity:0; transform:translateX(-14px) scale(.996); }
.review-workspace-back-enter-from { opacity:0; transform:translateX(-20px) scale(.996); }
.review-workspace-back-leave-to { opacity:0; transform:translateX(28px) scale(.992); }
.review-status { display:inline-flex; align-items:center; gap:7px; color:var(--md-sys-color-on-surface-variant); font-size:12px; font-weight:600; white-space:nowrap; }
.review-status i { width:7px; height:7px; border-radius:50%; background:var(--md-sys-color-outline); }
.review-status--pending i { background:#e18c00; }
.review-status--revision i { background:var(--md-sys-color-tertiary); }
.review-status--published i { background:#2e7d32; }
.review-status--rejected i { background:var(--md-sys-color-error); }
:deep(.review-list-table tbody td) { height:76px; }
@media (prefers-reduced-motion:reduce) {
  .review-workspace-forward-enter-active,.review-workspace-back-enter-active,.review-workspace-forward-leave-active,.review-workspace-back-leave-active { transition:none; }
}
</style>
