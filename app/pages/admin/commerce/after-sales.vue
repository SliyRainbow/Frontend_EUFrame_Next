<script setup lang="ts">
/**
 * 售后裁定台：买家不同意店主的拒绝、申请了平台介入的售后在这里裁定；退款没退成的在这里重新发起。
 *
 * 默认只看「待平台裁定」——平台在这里要做的事就是它们；其余状态留着查询用（客服拿着买家的问题来查）。
 * 裁定与重新发起都在详情弹层里做：裁定的人要先看清买家的申请原因和店主的拒绝理由。
 *
 * 地址栏带 `?id=` 时直接打开那张售后：订单详情里的「售后」就是这样链过来的，刷新、转发链接都还在。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import AdminCommerceStatus from '../../../components/admin/commerce/AdminCommerceStatus.vue'
import AdminAfterSaleDetailDialog from '../../../components/admin/commerce/AdminAfterSaleDetailDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { fetchAdminAfterSales } from '../../../features/commerce/api/after-sale-admin'
import type { AfterSale, AfterSaleStatus } from '../../../features/commerce/model/after-sale'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../utils/amount'
import { isValidId, routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.afterSales'
const PAGE_SIZE = 20

type Filter = AfterSaleStatus | 'ALL'
/** 待裁定在最前（默认），其次是全部，其余按售后走的先后排。 */
const FILTERS: Filter[] = [
  'ESCALATED', 'ALL', 'REQUESTED', 'REJECTED', 'AWAITING_RETURN', 'RETURN_SHIPPED', 'REFUNDING', 'REFUNDED', 'WITHDRAWN', 'CLOSED'
]
const DEFAULT_FILTER: Filter = 'ESCALATED'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function filterFromQuery(): Filter {
  const value = routeParamId(route.query.status as string | string[] | undefined).toUpperCase()
  return (FILTERS as string[]).includes(value) ? value as Filter : DEFAULT_FILTER
}

function idFromQuery(): string | null {
  const value = routeParamId(route.query.id as string | string[] | undefined)
  return isValidId(value) ? value : null
}

const filter = ref<Filter>(filterFromQuery())
const rows = ref<AfterSale[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
/** 正在看的售后；null 即弹层关闭。 */
const { sessionKey, isAuthenticated, isAdministrator } = useAuthSession()
const requestedId = computed(idFromQuery)
const viewingId = computed(() => isAuthenticated.value && isAdministrator.value ? requestedId.value : null)
const reads = useRequestScope(computed(() => JSON.stringify([sessionKey.value, filter.value])))
let mounted = false
watch(sessionKey, () => {
  rows.value = []
  totalPages.value = totalElements.value = 0
  pending.value = loadFailed.value = false
  page.value = 1
  if (mounted && isAuthenticated.value && isAdministrator.value) void load(1)
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => FILTERS.map((key) => ({
  key,
  label: key === 'ALL' ? t(`${PAGE}.filters.all`) : t(`admin.commerce.afterSaleStatus.${key}`)
})))

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'order', label: t(`${PAGE}.columns.order`), width: '13rem' },
  { key: 'merchant', label: t(`${PAGE}.columns.merchant`) },
  { key: 'type', label: t(`${PAGE}.columns.type`), width: '7rem' },
  { key: 'status', label: t(`${PAGE}.columns.status`), width: '7.5rem' },
  { key: 'value', label: t(`${PAGE}.columns.value`), width: '8rem', align: 'right' },
  { key: 'createdAt', label: t(`${PAGE}.columns.createdAt`), width: '9.5rem' },
  { key: 'dueAt', label: t(`${PAGE}.columns.dueAt`), width: '9.5rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), width: '6rem', align: 'right' }
])

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function fetchPage(pageNumber: number, signal: AbortSignal) {
  return fetchAdminAfterSales({
    status: filter.value === 'ALL' ? null : filter.value,
    page: pageNumber,
    size: PAGE_SIZE
  }, { apiBase, signal })
}

async function load(nextPage = page.value) {
  if (!isAuthenticated.value || !isAdministrator.value) return
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    let target = nextPage
    let result = await fetchPage(target, request.signal)
    if (!request.current()) return
    // 裁定后这张单离开了「待裁定」，最后一页可能空了：退回新的最后一页，而不是停在一张空表上
    if (result.content.length === 0 && result.totalPages > 0 && target > result.totalPages) {
      target = result.totalPages
      result = await fetchPage(target, request.signal)
      if (!request.current()) return
    }
    rows.value = result.content
    page.value = target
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

/** 筛选与打开的售后同步到地址栏：刷新、转发链接都还在。 */
function syncQuery(id: string | null = requestedId.value) {
  void router.replace({
    query: {
      ...route.query,
      status: filter.value === DEFAULT_FILTER ? undefined : filter.value,
      id: id ?? undefined
    }
  })
}

function switchFilter(next: string) {
  const value = next as Filter
  if (value === filter.value) return
  filter.value = value
  syncQuery()
  void load(1)
}

function openDetail(row: AfterSale) {
  syncQuery(row.id)
}

function closeDetail() {
  syncQuery(null)
}

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

function valueOf(row: AfterSale): string {
  return row.refundAmount !== null ? money(row.refundAmount) : t('admin.commerce.points', { points: row.refundPoints })
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

onMounted(() => { mounted = true; void load(1) })
</script>

<template>
  <section data-testid="admin-after-sales-page" class="space-y-4">
    <PageHeader icon="i-lucide-scale" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

    <AdminListToolbar
      test-id="admin-after-sales-toolbar"
      :tabs="tabs"
      :active-key="filter"
      :tabs-label="t(`${PAGE}.filterLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      @update:active-key="switchFilter"
      @refresh="load()"
    />

    <LoadErrorState
      v-if="loadFailed && !rows.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load()"
    />

    <DataTable
      v-else
      :columns="columns"
      :rows="rows"
      :loading="pending && !rows.length"
      :refreshing="pending && rows.length > 0"
      :empty-text="filter === 'ESCALATED' ? t(`${PAGE}.emptyEscalated`) : t(`${PAGE}.empty`)"
      :row-key="row => row.id"
      data-testid="admin-after-sales-table"
    >
      <template #cell-order="{ row }">
        <NuxtLink
          :to="`/admin/commerce/orders/${(row as AfterSale).orderId}`"
          class="admin-code-link"
        >{{ (row as AfterSale).orderNo }}<UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-60" /></NuxtLink>
      </template>

      <template #cell-merchant="{ row }">
        <NuxtLink
          :to="`/admin/commerce/merchants?id=${(row as AfterSale).merchantId}`"
          class="admin-entity-chip"
        >
          <UIcon name="i-lucide-store" class="size-3.5 shrink-0 opacity-75" />
          <span class="truncate">{{ (row as AfterSale).merchantName ?? t('admin.commerce.unknownMerchant', { id: (row as AfterSale).merchantId }) }}</span>
        </NuxtLink>
      </template>

      <template #cell-type="{ row }">
        <span class="text-xs">{{ t(`admin.commerce.afterSaleType.${(row as AfterSale).type}`) }}</span>
      </template>

      <template #cell-status="{ row }">
        <AdminCommerceStatus kind="afterSale" :status="(row as AfterSale).status" />
      </template>

      <template #cell-value="{ row }">
        <span class="text-sm tabular-nums">{{ valueOf(row as AfterSale) }}</span>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="text-xs">{{ time((row as AfterSale).createdAt) }}</span>
      </template>

      <template #cell-dueAt="{ row }">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ time((row as AfterSale).dueAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <md-text-button :data-testid="`admin-after-sales-view-${(row as AfterSale).id}`" @click="openDetail(row as AfterSale)">
          {{ (row as AfterSale).status === 'ESCALATED' ? t(`${PAGE}.decide`) : t(`${PAGE}.view`) }}
        </md-text-button>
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

    <ClientOnly>
      <AdminAfterSaleDetailDialog :after-sale-id="viewingId" @close="closeDetail" @changed="load()" />
    </ClientOnly>
  </section>
</template>
