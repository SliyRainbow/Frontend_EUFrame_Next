<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRouter, useRuntimeConfig } from '#imports'
import Pagination from '../../../components/admin/Pagination.vue'
import CreatorMobileTabs from '../../../components/creator/CreatorMobileTabs.vue'
import UMdSelect from '../../../components/UMdSelect.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useCreatorWorks } from '../../../composables/content/useCreatorWorks'
import { deleteContentArticle } from '../../../features/content/api/content-authoring'
import { resolveArticleDetailRoute, resolveCreatorEditRoute } from '../../../features/content/presentation/article-detail-route'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { CONTENT_TYPE_ICONS } from '../../../features/content/presentation/content-type-icons'
import {
  CREATOR_CONTENT_TYPES,
  CREATOR_WORK_STATUSES,
  type CreatorContentType,
  type CreatorRevisionStatus,
  type CreatorWorkItem,
  type CreatorWorksSort,
  type CreatorWorkStatus
} from '../../../features/content/api/content-creator-dashboard'


definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t, locale } = useI18n()
const router = useRouter()
const config = useRuntimeConfig()
const feedback = useFeedback()
const works = useCreatorWorks()
const deleting = ref<CreatorWorkItem | null>(null)
const deletePending = ref(false)

useSeo({ title: () => t('creator.works.seoTitle'), robots: 'noindex,nofollow' })

const typeOptions = computed(() => [
  { value: '', label: t('creator.works.filters.allTypes') },
  ...CREATOR_CONTENT_TYPES.map(value => ({ value, label: t(`creator.types.${value}.label`) }))
])
const statusOptions = computed(() => [
  { value: '', label: t('creator.works.filters.allStatuses') },
  ...CREATOR_WORK_STATUSES.map(value => ({ value, label: t(`creator.status.${value}`) }))
])
const sortOptions = computed(() => [
  { value: 'UPDATED', label: t('creator.works.sort.UPDATED') },
  { value: 'VIEWS', label: t('creator.works.sort.VIEWS') },
  { value: 'LIKES', label: t('creator.works.sort.LIKES') }
])

const activeType = computed(() => works.type.value ?? '')
const activeStatus = computed(() => works.status.value ?? '')

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatDate(value: string): string {
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return value
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(parsed))
}

function statusClass(status: CreatorWorkStatus): string {
  if (status === 'PUBLISHED') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'REJECTED') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
  if (status === 'IN_REVIEW') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
}

function revisionClass(status: CreatorRevisionStatus): string {
  if (status === 'REJECTED') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
  if (status === 'IN_REVIEW') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  return 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
}

/** 任何状态都能改：已发布的作品改的是修订稿，线上版本不受影响 */
function editWork(item: CreatorWorkItem) {
  const target = resolveCreatorEditRoute(item)
  if (target) void router.push(target)
}

/** 读者能看到的作品才有作品页 */
function viewRoute(item: CreatorWorkItem): string | null {
  return item.status === 'PUBLISHED' ? resolveArticleDetailRoute(item.type, item.id) : null
}

async function confirmDelete() {
  const item = deleting.value
  if (!item || deletePending.value) return
  deletePending.value = true
  try {
    await deleteContentArticle(item.id, item.version, { apiBase: config.public.apiBase as string | undefined })
    deleting.value = null
    feedback.success(t('creator.works.deleteDialog.deleted', { title: item.title }))
    await reload()
  } catch (error) {
    feedback.error(error instanceof Error ? error : undefined)
  } finally {
    deletePending.value = false
  }
}

async function reload() {
  try { await works.load() } catch { /* visible page error */ }
}

async function changeType(value: string) {
  try { await works.setType(value ? value as CreatorContentType : undefined) } catch { /* visible page error */ }
}

async function changeStatus(value: string) {
  try { await works.setStatus(value ? value as CreatorWorkStatus : undefined) } catch { /* visible page error */ }
}

async function changeSort(value: string) {
  try { await works.setSort(value as CreatorWorksSort) } catch { /* visible page error */ }
}

async function goToPage(page: number) {
  try { await works.goToPage(page) } catch { /* visible page error */ }
}

onMounted(() => { void reload() })
</script>

<template>
  <div data-testid="creator-works-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />

    <header class="border-b border-slate-200 pb-4 dark:border-slate-800">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ t('creator.works.title') }}</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('creator.works.description') }}</p>
      </div>
    </header>

    <section data-testid="creator-works-filters" class="grid gap-3 rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
      <UMdSelect
        :model-value="activeType"
        :options="typeOptions"
        :label="t('creator.works.filters.type')"
        :disabled="works.pending.value"
        test-id="creator-works-type"
        @update:model-value="changeType"
      />
      <UMdSelect
        :model-value="activeStatus"
        :options="statusOptions"
        :label="t('creator.works.filters.status')"
        :disabled="works.pending.value"
        test-id="creator-works-status"
        @update:model-value="changeStatus"
      />
      <UMdSelect
        :model-value="works.sort.value"
        :options="sortOptions"
        :label="t('creator.works.filters.sort')"
        :disabled="works.pending.value"
        test-id="creator-works-sort"
        @update:model-value="changeSort"
      />
    </section>

    <div v-if="works.pending.value && !works.page.value" data-testid="creator-works-loading" class="space-y-2">
      <div v-for="index in 5" :key="index" class="h-16 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
    </div>

    <section v-else-if="works.error.value && !works.page.value" data-testid="creator-works-error" class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-md border border-rose-200 bg-rose-50 p-5 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
      <p class="text-sm text-rose-700 dark:text-rose-200">{{ t('creator.works.loadFailed') }}</p>
      <button type="button" class="h-9 rounded-md bg-rose-600 px-4 text-sm font-semibold text-white" @click="reload">{{ t('creator.actions.retry') }}</button>
    </section>

    <section v-else-if="works.items.value.length" data-testid="creator-works-list" class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div class="hidden grid-cols-[minmax(14rem,1fr)_10rem_9rem_6rem_6rem_12rem] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400 md:grid">
        <span>{{ t('creator.works.columns.work') }}</span><span>{{ t('creator.works.columns.status') }}</span><span>{{ t('creator.works.columns.updated') }}</span><span class="text-right">{{ t('creator.metrics.views') }}</span><span class="text-right">{{ t('creator.metrics.likes') }}</span><span class="text-right">{{ t('creator.works.columns.action') }}</span>
      </div>
      <article v-for="item in works.items.value" :key="item.id" :data-testid="`creator-work-${item.id}`" class="grid gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 dark:border-slate-800 md:grid-cols-[minmax(14rem,1fr)_10rem_9rem_6rem_6rem_12rem] md:items-center">
        <div class="flex min-w-0 items-center gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><UIcon :name="CONTENT_TYPE_ICONS[item.type]" class="size-4" /></span>
          <div class="min-w-0">
            <h2 class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ item.title }}</h2>
            <p class="mt-0.5 truncate text-xs text-slate-500">{{ item.summary || t('creator.list.noSummary') }}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-1">
          <span :class="['inline-flex rounded-full px-2 py-1 text-xs font-semibold', statusClass(item.status)]">{{ t(`creator.status.${item.status}`) }}</span>
          <span v-if="item.revisionStatus" :data-testid="`creator-work-revision-${item.id}`" :class="['inline-flex rounded-full px-2 py-1 text-xs font-semibold', revisionClass(item.revisionStatus)]">{{ t(`creator.revisionStatus.${item.revisionStatus}`) }}</span>
        </div>
        <p class="text-xs text-slate-500 dark:text-slate-400">{{ formatDate(item.updatedAt) }}</p>
        <div class="flex gap-5 text-xs text-slate-500 dark:text-slate-400 md:contents">
          <p class="tabular-nums md:text-right"><span class="md:hidden">{{ t('creator.metrics.views') }} </span>{{ formatNumber(item.views) }}</p>
          <p class="tabular-nums md:text-right"><span class="md:hidden">{{ t('creator.metrics.likes') }} </span>{{ formatNumber(item.likes) }}</p>
        </div>
        <div class="flex items-center gap-1 md:justify-end">
          <button type="button" :data-testid="`creator-work-edit-${item.id}`" class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800" @click="editWork(item)">
            <UIcon name="i-lucide-pencil" class="size-3.5" />{{ t('creator.works.actions.edit') }}
          </button>
          <NuxtLink v-if="viewRoute(item)" :to="viewRoute(item) || ''" :data-testid="`creator-work-view-${item.id}`" class="grid size-9 place-items-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" :title="t('creator.works.actions.view')" :aria-label="t('creator.works.actions.view')">
            <UIcon name="i-lucide-eye" class="size-4" />
          </NuxtLink>
          <button type="button" :data-testid="`creator-work-delete-${item.id}`" class="grid size-9 place-items-center rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40" :title="t('creator.works.actions.delete')" :aria-label="t('creator.works.actions.delete')" @click="deleting = item">
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </button>
        </div>
      </article>
    </section>

    <section v-else-if="works.page.value" data-testid="creator-works-empty" class="flex min-h-44 flex-col items-center justify-center gap-2 rounded-md border border-slate-200 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900">
      <UIcon name="i-lucide-files" class="size-6 text-slate-400" />
      <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-100">{{ t('creator.works.emptyTitle') }}</h2>
      <p class="text-xs text-slate-500">{{ t('creator.works.emptyDescription') }}</p>
    </section>

    <Pagination :model-value="works.currentPage.value" :total-pages="works.totalPages.value" :total-elements="works.totalElements.value" :disabled="works.pending.value" @update:model-value="goToPage" />

    <ModalDialog :open="deleting !== null" data-testid="creator-work-delete-dialog" icon="i-lucide-trash-2" :title="t('creator.works.deleteDialog.title')" @close="deleting = null">
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.works.deleteDialog.message', { title: deleting?.title ?? '' }) }}</p>
      <template #actions>
        <md-text-button :disabled="deletePending" @click="deleting = null">{{ t('creator.works.deleteDialog.cancel') }}</md-text-button>
        <md-filled-button data-testid="creator-work-delete-confirm" :disabled="deletePending" @click="confirmDelete">{{ t('creator.works.deleteDialog.confirm') }}</md-filled-button>
      </template>
    </ModalDialog>
  </div>
</template>
