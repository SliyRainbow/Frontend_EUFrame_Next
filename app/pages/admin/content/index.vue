<script setup lang="ts">
/**
 * 内容审核与管理页面：承载待审队列（新投稿与修订稿按提交时间升序）与全量作品检索，
 * 支持通过 URL 查询参数同步筛选视图（?view=）或直达指定稿件审核台（?review=）。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import AdminStatusBadge, { type AdminStatusTone } from '../../../components/admin/AdminStatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ReviewReasonDialog from '../../../components/admin/review/ReviewReasonDialog.vue'
import ReviewWorkbench from '../../../components/admin/review/ReviewWorkbench.vue'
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

/** 当前处于原因填写弹窗中的处置动作及内部审核备注 */
const moderation = ref<{ action: ModerationAction, note?: string, initialReason?: string } | null>(null)
watch(sessionKey, () => { moderation.value = null }, { flush: 'sync' })

/** 标识当前稿件是否由待审队列进入，用于审结后自动流转至下一篇 */
const openedFromQueue = ref(false)
const workspaceDirection = ref<'forward' | 'back'>('forward')
const listScrollTop = ref(0)
const workspaceTransitionName = computed(() => `review-workspace-${workspaceDirection.value}`)
const showingWorkspace = computed(() => desk.detail.value !== null || desk.loading.value)

const tabs = computed<AdminToolbarTab[]>(() => ADMIN_CONTENT_VIEWS.map(view => ({ key: view, label: t(`${PAGE}.views.${view}`) })))
const queueColumns = computed<AdminTableColumn[]>(() => [
  { key: 'title', label: t(`${PAGE}.columns.title`) },
  { key: 'type', label: t(`${PAGE}.columns.type`), width: '6rem' },
  { key: 'subject', label: t(`${PAGE}.columns.subject`), width: '7.5rem' },
  { key: 'author', label: t(`${PAGE}.columns.author`), width: '11rem' },
  { key: 'submittedAt', label: t(`${PAGE}.columns.submittedAt`), width: '10.5rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), align: 'right', width: '7.5rem' }
])
const workColumns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t(`${PAGE}.columns.id`), width: '5rem' },
  { key: 'title', label: t(`${PAGE}.columns.title`) },
  { key: 'type', label: t(`${PAGE}.columns.type`), width: '6rem' },
  { key: 'author', label: t(`${PAGE}.columns.author`), width: '11rem' },
  { key: 'status', label: t(`${PAGE}.columns.status`), width: '9.5rem' },
  { key: 'updatedAt', label: t(`${PAGE}.columns.updatedAt`), width: '10.5rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), align: 'right', width: '6.5rem' }
])
const queueRemaining = computed(() => openedFromQueue.value && list.view.value === 'queue' ? list.totalElements.value : null)
const moderationSubject = computed(() => desk.detail.value ? reviewedArticle(desk.detail.value).title : '')

function resolveViewQuery(raw: unknown): AdminContentView | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw
  return typeof candidate === 'string' && (ADMIN_CONTENT_VIEWS as readonly string[]).includes(candidate)
    ? (candidate as AdminContentView)
    : null
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function statusBadgeTone(status: AdminContentItem['status']): AdminStatusTone {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'REJECTED') return 'danger'
  if (status === 'IN_REVIEW') return 'warning'
  return 'neutral'
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function reload() {
  try { await list.load() } catch (error) { handleError(error) }
}

function onView(key: string) {
  const next = key as AdminContentView
  void router.replace({ query: { ...route.query, view: next === 'queue' ? undefined : next } })
  list.setView(next).catch(handleError)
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
 * 审核决策完成后流转：从待审队列进入时自动定位并打开下一篇待审稿件，队列清空则返回列表。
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

function startModeration(action: ModerationAction, note?: string, flaggedChapters?: string[]) {
  const initialReason = action === 'reject' && flaggedChapters?.length
    ? t(`${PAGE}.review.reasonDialog.flaggedChaptersPrefix`, { chapters: flaggedChapters.join('、') })
    : ''
  moderation.value = { action, note, initialReason }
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

watch(() => route.query.view, (rawView) => {
  const next = resolveViewQuery(rawView) ?? 'queue'
  if (next !== list.view.value) {
    list.setView(next).catch(handleError)
  }
})

onMounted(() => {
  const initialView = resolveViewQuery(route.query.view)
  if (initialView && initialView !== list.view.value) {
    list.view.value = initialView
  }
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
          :refreshing="list.pending.value && list.queueItems.value.length > 0"
          :empty-text="t(`${PAGE}.queueEmpty`)" :row-key="row => (row as ReviewQueueItem).id"
        >
          <template #cell-title="{ row }">
            <div class="flex min-w-[280px] items-center gap-3.5 py-2">
              <div class="h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)]">
                <img v-if="(row as ReviewQueueItem).coverUrl" :src="(row as ReviewQueueItem).coverUrl!" alt="" loading="lazy" decoding="async" class="size-full object-cover">
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]"><UIcon name="i-lucide-image-off" class="size-4" /></div>
              </div>
              <p class="line-clamp-2 font-semibold text-[var(--md-sys-color-on-surface)]">{{ (row as ReviewQueueItem).title || t(`${PAGE}.untitled`) }}</p>
            </div>
          </template>
          <template #cell-type="{ row }">
            <AdminStatusBadge size="sm" tone="neutral" :label="t(`creator.types.${(row as ReviewQueueItem).type}.label`)" />
          </template>
          <template #cell-subject="{ row }">
            <AdminStatusBadge
              size="sm"
              :tone="(row as ReviewQueueItem).subject === 'REVISION' ? 'info' : 'warning'"
              :label="t(`${PAGE}.subject.${(row as ReviewQueueItem).subject}`)"
              :data-testid="`queue-subject-${(row as ReviewQueueItem).id}`"
            />
          </template>
          <template #cell-author="{ row }">
            <NuxtLink :to="`/admin/users/${(row as ReviewQueueItem).authorId}`" class="group inline-flex max-w-full min-w-0 flex-col rounded-xl px-2.5 py-1 -ml-2.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">{{ (row as ReviewQueueItem).authorNickname || (row as ReviewQueueItem).authorUsername }}</p>
              <p class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">@{{ (row as ReviewQueueItem).authorUsername }}</p>
            </NuxtLink>
          </template>
          <template #cell-submittedAt="{ row }">
            <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formatDate((row as ReviewQueueItem).submittedAt) }}</span>
          </template>
          <template #cell-actions="{ row }">
            <md-text-button trailing-icon :data-testid="`queue-open-${(row as ReviewQueueItem).id}`" @click="openReview((row as ReviewQueueItem).id, true)">
              {{ t(`${PAGE}.actions.review`) }}<UIcon slot="icon" name="i-lucide-chevron-right" />
            </md-text-button>
          </template>
        </DataTable>

        <DataTable
          v-else data-testid="admin-content-works" class="review-list-table" :columns="workColumns"
          :rows="list.workItems.value" :loading="list.pending.value && !list.workItems.value.length"
          :refreshing="list.pending.value && list.workItems.value.length > 0"
          :empty-text="t('admin.common.empty')" :row-key="row => (row as AdminContentItem).id"
        >
          <template #cell-id="{ row }">
            <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">#{{ (row as AdminContentItem).id }}</span>
          </template>
          <template #cell-title="{ row }">
            <div class="flex min-w-[280px] items-center gap-3.5 py-2">
              <div class="h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)]">
                <img v-if="(row as AdminContentItem).coverUrl" :src="(row as AdminContentItem).coverUrl!" alt="" loading="lazy" decoding="async" class="size-full object-cover">
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]"><UIcon name="i-lucide-image-off" class="size-4" /></div>
              </div>
              <div class="min-w-0">
                <p class="line-clamp-1 font-semibold text-[var(--md-sys-color-on-surface)]">{{ (row as AdminContentItem).title || t(`${PAGE}.untitled`) }}</p>
                <p class="mt-1 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ (row as AdminContentItem).summary || t(`${PAGE}.noSummary`) }}</p>
              </div>
            </div>
          </template>
          <template #cell-type="{ row }">
            <AdminStatusBadge size="sm" tone="neutral" :label="t(`creator.types.${(row as AdminContentItem).type}.label`)" />
          </template>
          <template #cell-author="{ row }">
            <NuxtLink :to="`/admin/users/${(row as AdminContentItem).authorId}`" class="group inline-flex max-w-full min-w-0 flex-col rounded-xl px-2.5 py-1 -ml-2.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">{{ (row as AdminContentItem).authorNickname || (row as AdminContentItem).authorUsername }}</p>
              <p class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">@{{ (row as AdminContentItem).authorUsername }}</p>
            </NuxtLink>
          </template>
          <template #cell-status="{ row }">
            <div class="flex flex-col items-start gap-1">
              <AdminStatusBadge size="sm" :tone="statusBadgeTone((row as AdminContentItem).status)" :label="t(`creator.status.${(row as AdminContentItem).status}`)" />
              <span v-if="(row as AdminContentItem).revisionStatus" class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]" :data-testid="`work-revision-${(row as AdminContentItem).id}`">
                {{ t(`${PAGE}.revisionStatus.${(row as AdminContentItem).revisionStatus}`) }}
              </span>
            </div>
          </template>
          <template #cell-updatedAt="{ row }">
            <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formatDate((row as AdminContentItem).updatedAt) }}</span>
          </template>
          <template #cell-actions="{ row }">
            <md-text-button trailing-icon :data-testid="`work-open-${(row as AdminContentItem).id}`" @click="openReview((row as AdminContentItem).id, false)">
              {{ t(`${PAGE}.actions.open`) }}<UIcon slot="icon" name="i-lucide-chevron-right" />
            </md-text-button>
          </template>
        </DataTable>

        <PaginationBar v-if="list.totalPages.value > 1" :current="list.currentPage.value" :total-pages="list.totalPages.value" :total-elements="list.totalElements.value" :disabled="list.pending.value" @change="onPageChange" />
      </div>

      <div v-else key="review-detail" class="review-workspace-pane pb-8">
        <div v-if="!desk.detail.value" class="grid min-h-[60dvh] place-items-center rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)]">
          <div class="text-center"><md-circular-progress indeterminate /><p class="mt-3 text-sm">{{ t(`${PAGE}.loadingDetail`) }}</p></div>
        </div>
        <ReviewWorkbench
          v-else :detail="desk.detail.value" :busy="desk.busy.value || desk.loading.value"
          :queue-remaining="queueRemaining" @close="closeReview" @approve="approve" @moderate="startModeration" @revise="revise"
        />
      </div>
    </Transition>

    <ReviewReasonDialog
      :action="moderation?.action ?? null" :subject-title="moderationSubject" :revision="desk.detail.value?.pending === 'REVISION'"
      :initial-reason="moderation?.initialReason ?? ''"
      :busy="desk.busy.value" @confirm="confirmModeration" @close="moderation = null"
    />
  </section>
</template>

<style scoped>
.review-workspace-pane { transform-origin: center top; }
.review-workspace-forward-enter-active, .review-workspace-back-enter-active { transition: opacity 320ms cubic-bezier(.05, .7, .1, 1), transform 320ms cubic-bezier(.05, .7, .1, 1); }
.review-workspace-forward-leave-active, .review-workspace-back-leave-active { transition: opacity 140ms cubic-bezier(.3, 0, .8, .15), transform 140ms cubic-bezier(.3, 0, .8, .15); }
.review-workspace-forward-enter-from { opacity: 0; transform: translateX(28px) scale(.992); }
.review-workspace-forward-leave-to { opacity: 0; transform: translateX(-14px) scale(.996); }
.review-workspace-back-enter-from { opacity: 0; transform: translateX(-20px) scale(.996); }
.review-workspace-back-leave-to { opacity: 0; transform: translateX(28px) scale(.992); }
:deep(.review-list-table tbody td) { height: 76px; }
@media (prefers-reduced-motion: reduce) {
  .review-workspace-forward-enter-active, .review-workspace-back-enter-active, .review-workspace-forward-leave-active, .review-workspace-back-leave-active { transition: none; }
}
</style>
