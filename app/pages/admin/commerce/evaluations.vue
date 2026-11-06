<script setup lang="ts">
/**
 * 评价处置台：看全站商品评价，屏蔽违规评价、解除屏蔽。
 *
 * 平台对评价只有屏蔽权，没有删除与修改——改写买家的原话比删掉它更糟，
 * 删除又会让买家以为评价"丢了"。屏蔽后评价从商品页消失、不计入汇总，
 * 作者本人在订单里能看到"已被屏蔽"和这里填写的理由，所以理由必填。
 *
 * 匿名只对公众匿名：处置台总是显示作者，并标出"匿名"，
 * 否则无从判断是不是同一个人在刷差评。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import EvaluationStars from '../../../components/commerce/EvaluationStars.vue'
import EvaluationPhotos from '../../../components/commerce/EvaluationPhotos.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  fetchAdminEvaluations,
  hideEvaluation,
  unhideEvaluation
} from '../../../features/commerce/api/evaluation-moderation'
import { formatEvaluationDate } from '../../../features/commerce/presentation/evaluation'
import {
  EVALUATION_HIDE_REASON_MAX_LENGTH,
  type EvaluationVisibility,
  type ModerationEvaluation
} from '../../../features/commerce/model/evaluation'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t, locale } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('admin.evaluations.title'), robots: 'noindex,nofollow' })

const VISIBILITY_FILTERS: EvaluationVisibility[] = ['all', 'visible', 'hidden']
const PAGE_SIZE = 20

const visibility = ref<EvaluationVisibility>('all')
const rows = ref<ModerationEvaluation[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
/** 正在处置的评价 id：只禁用那一行的按钮，不锁整张表。 */
const busyId = ref<string | null>(null)

const hiding = ref<ModerationEvaluation | null>(null)
const reason = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, visibility.value, page.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; busyId.value = null; hiding.value = null; reason.value = ''
}, { flush: 'sync' })
function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'evaluation', label: t('admin.evaluations.columns.evaluation') },
  { key: 'product', label: t('admin.evaluations.columns.product'), width: '14rem' },
  { key: 'status', label: t('admin.evaluations.columns.status'), width: '14rem' },
  { key: 'actions', label: t('admin.evaluations.columns.actions'), width: '8rem', align: 'right' }
])

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchAdminEvaluations({ visibility: visibility.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function switchVisibility(next: EvaluationVisibility) {
  if (visibility.value === next) return
  visibility.value = next
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

/** 处置后重拉：带筛选时该行已离开当前列表，总数与分页都会变（与商品处置台同一做法）。 */
async function dispatch(target: ModerationEvaluation, action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busyId.value) return false
  const request = writes.begin()
  busyId.value = target.id
  try {
    await action(request.signal)
    if (!request.current()) return false
    feedback.success(t(successKey))
    await load()
    return request.current()
  } catch (error) {
    if (request.current()) handleError(error)
    return false
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function openHide(row: ModerationEvaluation) {
  hiding.value = row
  reason.value = ''
}

async function confirmHide() {
  const target = hiding.value
  const text = reason.value.trim()
  if (!target || !text) return
  const changed = await dispatch(target, signal => hideEvaluation(target.id, text, { apiBase, signal }), 'admin.evaluations.hidden')
  if (changed && hiding.value === target) hiding.value = null
}

function unhide(row: ModerationEvaluation) {
  void dispatch(row, signal => unhideEvaluation(row.id, { apiBase, signal }), 'admin.evaluations.unhidden')
}

onMounted(() => { void load() })
</script>

<template>
  <div data-testid="admin-evaluations-page">
    <PageHeader
      icon="i-lucide-message-square-text"
      :title="t('admin.evaluations.title')"
      :description="t('admin.evaluations.description')"
    />

    <div class="mt-4 flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in VISIBILITY_FILTERS"
        :key="filter"
        :data-testid="`admin-evaluations-filter-${filter}`"
        :label="t(`admin.evaluations.visibility.${filter}`)"
        :selected="visibility === filter || undefined"
        @click="switchVisibility(filter)"
      />
    </div>

    <DataTable
      class="mt-4"
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="t('admin.evaluations.empty')"
      :row-key="row => row.id"
    >
      <template #cell-evaluation="{ row }">
        <div class="space-y-1.5 py-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ row.authorName ?? t('admin.evaluations.authorUnknown') }}
            </span>
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">UID {{ row.authorUserId }}</span>
            <span
              v-if="row.anonymous"
              :data-testid="`admin-evaluation-anonymous-${row.id}`"
              class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >{{ t('admin.evaluations.anonymous') }}</span>
            <span
              v-if="row.systemDefault"
              :data-testid="`admin-evaluation-default-${row.id}`"
              class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >{{ t('admin.evaluations.systemDefault') }}</span>
            <span
              v-if="row.orderLineId === null"
              class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >{{ t('admin.evaluations.imported') }}</span>
          </div>
          <div class="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <EvaluationStars :score="row.score" />
            <time :datetime="row.createdAt">{{ formatEvaluationDate(row.createdAt, locale) }}</time>
          </div>
          <p v-if="row.content" class="line-clamp-4 whitespace-pre-line break-words text-sm text-[var(--md-sys-color-on-surface)]">{{ row.content }}</p>
          <EvaluationPhotos :urls="row.imageUrls" />
          <p v-if="row.replyContent" class="break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span class="font-medium">{{ t('pages.market.evaluations.reply') }}</span>{{ row.replyContent }}
          </p>
        </div>
      </template>

      <template #cell-product="{ row }">
        <div class="space-y-1 text-sm">
          <NuxtLink
            :to="`/market/${row.productId}`"
            target="_blank"
            class="line-clamp-2 text-[var(--md-sys-color-primary)] hover:underline"
          >
            {{ row.productTitle ?? t('admin.evaluations.productId', { id: row.productId }) }}
          </NuxtLink>
          <p v-if="row.skuName" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.market.evaluations.sku', { name: row.skuName }) }}
          </p>
        </div>
      </template>

      <template #cell-status="{ row }">
        <div v-if="row.hiddenAt" class="space-y-1 text-sm">
          <span class="rounded-full bg-[var(--md-sys-color-error-container)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-error-container)]">
            {{ t('admin.evaluations.visibility.hidden') }}
          </span>
          <p v-if="row.hiddenReason" class="line-clamp-3 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.hiddenReason }}</p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.evaluations.hiddenBy', { uid: row.hiddenBy ?? '-', date: formatEvaluationDate(row.hiddenAt, locale) }) }}
          </p>
        </div>
        <span v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.evaluations.visibility.visible') }}</span>
      </template>

      <template #cell-actions="{ row }">
        <md-text-button
          v-if="row.hiddenAt"
          :data-testid="`admin-evaluations-unhide-${row.id}`"
          :disabled="busyId !== null || undefined"
          @click="unhide(row)"
        >
          {{ t('admin.evaluations.unhide') }}
        </md-text-button>
        <md-text-button
          v-else
          :data-testid="`admin-evaluations-hide-${row.id}`"
          :disabled="busyId !== null || undefined"
          @click="openHide(row)"
        >
          {{ t('admin.evaluations.hide') }}
        </md-text-button>
      </template>
    </DataTable>

    <Pagination
      v-if="totalPages > 1"
      class="mt-4"
      :model-value="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @update:model-value="changePage"
    />

    <ModalDialog
      :open="hiding !== null"
      :title="t('admin.evaluations.hideTitle')"
      data-testid="admin-evaluations-hide-dialog"
      @close="hiding = null"
    >
      <p class="mb-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.evaluations.hideHint') }}</p>
      <md-outlined-text-field
        class="w-full"
        data-testid="admin-evaluations-reason"
        type="textarea"
        :rows="3"
        :label="t('admin.evaluations.reason')"
        :value="reason"
        required
        :maxlength="EVALUATION_HIDE_REASON_MAX_LENGTH"
        @input="reason = valueFromEvent($event)"
      />
      <template #actions>
        <md-text-button @click="hiding = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="admin-evaluations-hide-confirm"
          :disabled="!reason.trim() || busyId !== null || undefined"
          @click="confirmHide"
        >
          {{ t('admin.evaluations.hide') }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </div>
</template>
