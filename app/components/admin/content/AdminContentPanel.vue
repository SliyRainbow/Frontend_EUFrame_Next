<script setup lang="ts">
/**
 * 作品投稿审核与作品目录统一工作区组件（`/admin/content`）：
 * - 默认聚焦新投稿与修订稿待审队列（`view = 'queue'`），审结后自动流转下一篇；
 * - 同页无缝切换全量作品、已发布与已驳回目录视图，并支持 `?review=` 深链直达单篇审核台。
 */
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import type { StatusTone } from '../../ui/StatusBadge.vue'
import ReviewListTable, { type ReviewListEntry } from '../review/ReviewListTable.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import ReviewReasonDialog from '../review/ReviewReasonDialog.vue'
import { ADMIN_CONTENT_VIEWS, useAdminContentList, type AdminContentView } from '../../../composables/admin/useAdminContentList'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useReviewWorkbench } from '../../../composables/admin/useReviewWorkbench'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import type { ContentType } from '../../../features/content/api/taxonomy'
import type { ModeratorRevisionPayload } from '../../../features/content/api/review'
import {
  reviewedArticle,
  type AdminContentItem,
  type ContentReviewDetail,
  type ModerationAction,
  type ModerationReason,
  type ReviewQueueItem,
  type ReviewSubject
} from '../../../features/content/model/review'
import { ApiError } from '../../../services/http'
import { isValidId, routeParamId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safeUrl'

const ReviewWorkbench = defineAsyncComponent(() => import('../review/ReviewWorkbench.vue'))

const emit = defineEmits<{
  'update:workspaceOpen': [open: boolean]
}>()

const PAGE = 'admin.content'
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const list = useAdminContentList()
const desk = useReviewWorkbench()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()
const { sessionKey } = useAuthSession()
const transitions = useRequestScope(sessionKey)

const moderation = ref<{ action: ModerationAction, note?: string, initialReason?: string } | null>(null)
const listLoadError = ref<string | null>(null)
watch(sessionKey, () => {
  moderation.value = null
  listLoadError.value = null
}, { flush: 'sync' })

const openedFromQueue = ref(false)
const workspaceDirection = ref<'forward' | 'back'>('forward')
const listScrollTop = ref(0)
const listPaneRef = ref<HTMLElement | null>(null)
const workspaceTransitionName = computed(() => `review-workspace-${workspaceDirection.value}`)
const showingWorkspace = computed(() => desk.detail.value !== null || desk.loading.value)
watch(showingWorkspace, open => emit('update:workspaceOpen', open), { immediate: true })

const tabs = computed<AdminToolbarTab[]>(() =>
  ADMIN_CONTENT_VIEWS.map(view => ({
    key: view,
    label: t(`${PAGE}.views.${view}`),
    badge: view === 'queue' ? navBadges.counts?.value.content : undefined
  }))
)
const isQueueView = computed(() => list.view.value === 'queue')
const queueRemaining = computed(() => openedFromQueue.value && isQueueView.value ? list.totalElements.value : null)
const entries = computed(() => {
  const items = isQueueView.value ? list.queueItems.value : list.workItems.value
  return items.map(toReviewEntry)
})
const moderationSubject = computed(() => desk.detail.value ? reviewedArticle(desk.detail.value).title : '')

function resolveViewQuery(raw: unknown): AdminContentView | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw
  return typeof candidate === 'string' && (ADMIN_CONTENT_VIEWS as readonly string[]).includes(candidate)
    ? (candidate as AdminContentView)
    : null
}

const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

function literatureScaleLabel(item: { type: string, chapterCount?: number | null, wordCount?: number | null }): string | null {
  if (item.type !== 'LITERATURE') return null
  const chapters = item.chapterCount ?? null
  if (chapters === null || chapters <= 0) return null
  if (typeof item.wordCount === 'number' && item.wordCount >= 0) {
    return t(`${PAGE}.literatureScale`, {
      chapters,
      words: numberFormat.value.format(item.wordCount)
    })
  }
  return t(`${PAGE}.literatureChaptersOnly`, { chapters })
}

function toReviewEntry(item: ReviewQueueItem | AdminContentItem): ReviewListEntry {
  const queued = 'subject' in item
  const authorName = item.authorNickname?.trim() || item.authorUsername
  return {
    id: item.id,
    title: item.title || t('admin.content.untitled'),
    coverUrl: safeImageUrl(item.coverUrl),
    summary: queued ? null : item.summary?.trim(),
    scale: literatureScaleLabel(item),
    category: t(`creator.types.${item.type}.label`),
    status: queued
      ? {
          label: t(`admin.content.subject.${item.subject}`),
          tone: item.subject === 'REVISION' ? 'info' : 'warning',
          testId: `queue-subject-${item.id}`
        }
      : { label: t(`creator.status.${item.status}`), tone: statusBadgeTone(item.status) },
    revision: !queued && item.revisionStatus ? t(`admin.content.revisionStatus.${item.revisionStatus}`) : null,
    authorId: item.authorId,
    authorName,
    authorDetail: authorName === item.authorUsername ? undefined : `@${item.authorUsername}`,
    date: queued ? item.submittedAt : item.updatedAt,
    actionTestId: `${queued ? 'queue' : 'work'}-open-${item.id}`
  }
}

function statusBadgeTone(status: AdminContentItem['status']): StatusTone {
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
  listLoadError.value = null
  try {
    await list.load()
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    const message = error instanceof Error ? error.message : t('admin.common.operationFailed')
    listLoadError.value = message
    feedback.error(error instanceof Error ? error : message)
  }
}

function onView(key: string) {
  const next = key as AdminContentView
  listLoadError.value = null
  void router.replace({ query: { ...route.query, view: next === 'queue' ? undefined : next } })
  list.setView(next).catch(handleError)
}

const CONTENT_TYPE_FILTERS: ReadonlyArray<ContentType | ''> = ['', 'VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME']
const REVIEW_SUBJECT_FILTERS: ReadonlyArray<ReviewSubject | ''> = ['', 'SUBMISSION', 'REVISION']
const filtersExpanded = ref(false)
const activeFilterCount = computed(() =>
  (list.typeFilter.value ? 1 : 0) + (isQueueView.value && list.subjectFilter.value ? 1 : 0)
)

function pickTypeFilter(next: ContentType | '', event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (list.typeFilter.value === next) {
    chip.selected = true
    return
  }
  listLoadError.value = null
  list.setTypeFilter(next).catch(handleError)
}

function pickSubjectFilter(next: ReviewSubject | '', event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (list.subjectFilter.value === next) {
    chip.selected = true
    return
  }
  listLoadError.value = null
  list.setSubjectFilter(next).catch(handleError)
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

/**
 * 进入单篇审核工作台前主动中止列表中尚未下载完成的封面图请求：
 * 浏览器仅移除 DOM 节点不会取消传输中的 `<img>` HTTP 流，多张数 MB 原图并发下载会占满媒体网关连接与带宽。
 */
function abortPendingListImages() {
  const root = listPaneRef.value
  if (!root) return
  for (const img of root.querySelectorAll('img')) {
    if (!img.complete) {
      img.removeAttribute('srcset')
      img.src = ''
    }
  }
}

async function openReview(id: string, fromQueue: boolean) {
  transitions.invalidate()
  workspaceDirection.value = 'forward'
  if (!showingWorkspace.value) {
    listScrollTop.value = contentScroller()?.scrollTop ?? 0
    abortPendingListImages()
  }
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

async function afterDecision(done: ContentReviewDetail) {
  void navBadges.refresh()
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
    void navBadges.refresh()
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

<template>
  <div>
    <Transition :name="workspaceTransitionName" mode="out-in" @after-enter="afterWorkspaceEnter">
      <div v-if="!showingWorkspace" ref="listPaneRef" key="review-list" class="review-workspace-pane sm:space-y-4">
        <PageHeader
          class="max-sm:sr-only"
          icon="i-lucide-library-big"
          :title="t(`${PAGE}.title`)"
          :description="t(`${PAGE}.description`)"
        />

        <div class="admin-table-card">
          <AdminListToolbar
            :tabs="tabs"
            :active-key="list.view.value"
            :tabs-label="t(`${PAGE}.filterLabel`)"
            :pending="list.pending.value"
            :searchable="!isQueueView"
            :search-value="list.keyword.value"
            :search-placeholder="t(`${PAGE}.keywordPlaceholder`)"
            test-id="admin-content-toolbar"
            @update:active-key="onView"
            @update:search-value="list.keyword.value = $event"
            @search="onSearch"
          >
            <template #extra>
              <component
                :is="filtersExpanded || activeFilterCount > 0 ? 'md-filled-tonal-button' : 'md-outlined-button'"
                type="button"
                data-testid="admin-content-filter-toggle"
                :aria-expanded="filtersExpanded ? 'true' : 'false'"
                class="admin-content-filter-toggle shrink-0"
                @click="filtersExpanded = !filtersExpanded"
              >
                <span class="inline-flex items-center gap-1.5">
                  <UIcon name="i-lucide-sliders-horizontal" class="size-3.5" />
                  <span>{{ t(`${PAGE}.filterLabel`) }}</span>
                  <span
                    v-if="activeFilterCount > 0"
                    class="grid h-4 min-w-4 place-items-center rounded-full bg-[var(--md-sys-color-primary)] px-1 text-[10px] font-bold leading-none text-[var(--md-sys-color-on-primary)]"
                  >{{ activeFilterCount }}</span>
                </span>
              </component>
            </template>
            <template v-if="filtersExpanded" #filters>
              <md-chip-set :aria-label="t(`${PAGE}.columns.type`)">
                <md-filter-chip
                  v-for="itemType in CONTENT_TYPE_FILTERS"
                  :key="itemType || 'all'"
                  :data-testid="`admin-content-type-${itemType || 'all'}`"
                  :label="itemType ? t(`creator.types.${itemType}.label`) : t(`${PAGE}.allTypes`)"
                  :selected="list.typeFilter.value === itemType"
                  @click="pickTypeFilter(itemType, $event)"
                />
              </md-chip-set>
              <md-chip-set v-if="isQueueView" :aria-label="t(`${PAGE}.columns.subject`)">
                <md-filter-chip
                  v-for="subj in REVIEW_SUBJECT_FILTERS"
                  :key="subj || 'all'"
                  :data-testid="`admin-content-subject-${subj || 'all'}`"
                  :label="subj ? t(`${PAGE}.subject.${subj}`) : t(`${PAGE}.allSubjects`)"
                  :selected="list.subjectFilter.value === subj"
                  @click="pickSubjectFilter(subj, $event)"
                />
              </md-chip-set>
            </template>
          </AdminListToolbar>

          <LoadErrorState
            v-if="listLoadError && !entries.length"
            compact
            :message="listLoadError"
            :pending="list.pending.value"
            @retry="reload"
          />

          <ReviewListTable
            v-else
            :data-testid="isQueueView ? 'admin-review-queue' : 'admin-content-works'"
            :rows="entries"
            :pending="list.pending.value"
            :queue="isQueueView"
            :category-label="t('admin.content.columns.type')"
            :status-label="t(isQueueView ? 'admin.content.columns.subject' : 'admin.content.columns.status')"
            :date-label="t(isQueueView ? 'admin.content.columns.submittedAt' : 'admin.content.columns.updatedAt')"
            :empty-text="t(isQueueView ? 'admin.content.queueEmpty' : 'admin.common.empty')"
            @open="openReview($event, isQueueView)"
          />

          <PaginationBar v-if="list.totalPages.value > 1" :current="list.currentPage.value" :total-pages="list.totalPages.value" :total-elements="list.totalElements.value" :disabled="list.pending.value" @change="onPageChange" />
        </div>
      </div>

      <div v-else key="review-detail" class="review-workspace-pane pb-8">
        <div v-if="!desk.detail.value" class="admin-surface-card grid min-h-[60dvh] place-items-center text-[var(--md-sys-color-on-surface-variant)]">
          <div class="text-center">
            <md-circular-progress indeterminate /><p class="mt-3 text-sm">
              {{ t(`${PAGE}.loadingDetail`) }}
            </p>
          </div>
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
  </div>
</template>

<style scoped>
.admin-content-filter-toggle {
  --md-outlined-button-container-height: 34px;
  --md-filled-tonal-button-container-height: 34px;
  --md-outlined-button-leading-space: 12px;
  --md-outlined-button-trailing-space: 12px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-outlined-button-label-text-size: 0.75rem;
  --md-filled-tonal-button-label-text-size: 0.75rem;
}
.review-workspace-pane { transform-origin: center top; }
.review-workspace-forward-enter-active, .review-workspace-back-enter-active { transition: opacity 320ms cubic-bezier(.05, .7, .1, 1), transform 320ms cubic-bezier(.05, .7, .1, 1); }
.review-workspace-forward-leave-active, .review-workspace-back-leave-active { transition: opacity 140ms cubic-bezier(.3, 0, .8, .15), transform 140ms cubic-bezier(.3, 0, .8, .15); }
.review-workspace-forward-enter-from { opacity: 0; transform: translateX(28px) scale(.992); }
.review-workspace-forward-leave-to { opacity: 0; transform: translateX(-14px) scale(.996); }
.review-workspace-back-enter-from { opacity: 0; transform: translateX(-20px) scale(.996); }
.review-workspace-back-leave-to { opacity: 0; transform: translateX(28px) scale(.992); }
@media (prefers-reduced-motion: reduce) {
  .review-workspace-forward-enter-active, .review-workspace-back-enter-active, .review-workspace-forward-leave-active, .review-workspace-back-leave-active { transition: none; }
}
</style>
