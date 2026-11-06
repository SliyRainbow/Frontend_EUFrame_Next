<script setup lang="ts">
/**
 * 订单总览：全站订单，新的在前；按状态筛、按店铺看，或拿着买家报的订单号精确查找。
 *
 * 只读——处置随售后与退款核对一起做。订单号是精确查找（至多一张，后端此时不看状态与店铺），
 * 所以查找时把状态与店铺条件一并清掉，界面上的条件与实际查询保持一致。
 *
 * 条件写在地址栏里（status / merchantId / orderNo）：店铺管理里的「订单」就是带着 merchantId 链过来的。
 * 「待退回的款项」不在这里另做一份，入口链到退款核对台的那一栏。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../../components/admin/DataTable.vue'
import Pagination from '../../../../components/admin/Pagination.vue'
import AdminCommerceStatus from '../../../../components/admin/commerce/AdminCommerceStatus.vue'
import MerchantAvatar from '../../../../components/commerce/MerchantAvatar.vue'
import { useFeedback } from '../../../../composables/ui/useFeedback'
import { useSeo } from '../../../../composables/ui/useSeo'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../../composables/ui/useRequestScope'
import { ApiError } from '../../../../services/http'
import { fetchAdminOrders, fetchRefundsDue } from '../../../../features/commerce/api/order-admin'
import { isCashPayable, isPointsPayable, type Order, type OrderStatus } from '../../../../features/commerce/model/order'
import { formatOrderTime } from '../../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../../utils/amount'
import { isValidId, routeParamId } from '../../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.orders'
const PAGE_SIZE = 20

type Filter = OrderStatus | 'ALL'
const FILTERS: Filter[] = ['ALL', 'PENDING_PAYMENT', 'PAID', 'SHIPPED', 'FULFILLED', 'CANCELLED', 'REFUNDED']

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function queryText(key: string): string {
  return routeParamId(route.query[key] as string | string[] | undefined)
}

function filterFromQuery(): Filter {
  const value = queryText('status').toUpperCase()
  return (FILTERS as string[]).includes(value) ? value as Filter : 'ALL'
}

const filter = ref<Filter>(filterFromQuery())
const merchantId = ref(isValidId(queryText('merchantId')) ? queryText('merchantId') : '')
const orderNo = ref(queryText('orderNo'))
const orderNoInput = ref(orderNo.value)
const rows = ref<Order[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
/** 待退回的款项有几笔：入口上标出来，有钱等着退时一眼看得到。 */
const dueCount = ref(0)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, filter.value, merchantId.value, orderNo.value]))
const countReads = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; dueCount.value = 0; orderNo.value = ''; orderNoInput.value = ''
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => FILTERS.map((key) => ({
  key,
  label: key === 'ALL' ? t(`${PAGE}.filters.all`) : t(`admin.commerce.orderStatus.${key}`)
})))

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'order', label: t(`${PAGE}.columns.order`), width: '13rem' },
  { key: 'merchant', label: t(`${PAGE}.columns.merchant`), width: '11rem' },
  { key: 'items', label: t(`${PAGE}.columns.items`) },
  { key: 'buyer', label: t(`${PAGE}.columns.buyer`), width: '7rem' },
  { key: 'total', label: t(`${PAGE}.columns.total`), width: '9rem', align: 'right' },
  { key: 'status', label: t(`${PAGE}.columns.status`), width: '6.5rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), width: '5rem', align: 'right' }
])

/** 店铺条件上显示店名：从列表里认出来；列表为空时只有编号。 */
const merchantFilterLabel = computed(() => {
  const name = rows.value.find((row) => row.merchantId === merchantId.value)?.merchantName
  return t(`${PAGE}.merchantFilter`, { name: name || `#${merchantId.value}` })
})

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function load(nextPage = page.value) {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchAdminOrders({
      status: filter.value === 'ALL' ? null : filter.value,
      merchantId: merchantId.value || null,
      orderNo: orderNo.value || null,
      page: nextPage,
      size: PAGE_SIZE
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    page.value = nextPage
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

/** 入口上的计数是增强信息：取不到就不标数字，不打扰（不弹错误）。 */
async function loadDueCount() {
  const request = countReads.begin(true)
  try {
    const result = await fetchRefundsDue({ page: 1, size: 1 }, { apiBase, signal: request.signal })
    if (request.current()) dueCount.value = result.totalElements
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
  } finally { request.finish() }
}

function applyFilters() {
  void router.replace({
    query: {
      ...route.query,
      status: filter.value === 'ALL' ? undefined : filter.value,
      merchantId: merchantId.value || undefined,
      orderNo: orderNo.value || undefined
    }
  })
  void load(1)
}

/** 换状态时订单号查找就不再适用（精确查找不看状态），一并清掉。 */
function switchFilter(next: string) {
  const value = next as Filter
  if (value === filter.value) return
  filter.value = value
  orderNo.value = ''
  orderNoInput.value = ''
  applyFilters()
}

function search(value: string) {
  orderNo.value = value.trim()
  orderNoInput.value = orderNo.value
  if (orderNo.value) {
    // 精确查找全站：状态与店铺条件不参与，界面上也别留着让人误会
    filter.value = 'ALL'
    merchantId.value = ''
  }
  applyFilters()
}

function clearMerchant() {
  merchantId.value = ''
  applyFilters()
}

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

/**
 * 合计：付清了的按实际付款方式显示（积分单显示积分，余额与现金显示钱）；
 * 没付的显示可选的成交标价（双价商品写成「或」）。
 */
function totalLabel(order: Order): string {
  if (order.paymentMethod === 'POINTS') return t('admin.commerce.points', { points: order.totalPoints })
  if (order.paymentMethod !== null) return money(order.totalAmount)
  const options: string[] = []
  if (isCashPayable(order)) options.push(money(order.totalAmount))
  if (isPointsPayable(order)) options.push(t('admin.commerce.points', { points: order.totalPoints }))
  return options.join(t('admin.commerce.or')) || money(order.totalAmount)
}

function itemsLabel(order: Order): string {
  const first = order.lines[0]
  if (!first) return t('admin.commerce.none')
  const quantity = order.lines.reduce((sum, line) => sum + line.quantity, 0)
  return order.lines.length > 1
    ? t(`${PAGE}.itemsMore`, { title: first.productTitle, count: quantity })
    : t(`${PAGE}.itemsOne`, { title: first.productTitle, count: quantity })
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

onMounted(() => {
  void load(1)
  void loadDueCount()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-orders-page" class="space-y-4">
    <PageHeader icon="i-lucide-receipt-text" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)">
      <template #actions>
        <md-outlined-button
          type="button"
          data-testid="admin-orders-refunds-due"
          @click="navigateTo({ path: '/admin/commerce/refunds', query: { tab: 'due' } })"
        >
          <UIcon slot="icon" name="i-lucide-undo-2" />
          {{ dueCount > 0 ? t(`${PAGE}.refundsDueCount`, { count: dueCount }) : t(`${PAGE}.refundsDue`) }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <AdminListToolbar
      test-id="admin-orders-toolbar"
      :tabs="tabs"
      :active-key="filter"
      :tabs-label="t(`${PAGE}.filterLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      searchable
      :search-value="orderNoInput"
      :search-placeholder="t(`${PAGE}.searchPlaceholder`)"
      @update:active-key="switchFilter"
      @update:search-value="orderNoInput = $event"
      @search="search"
      @refresh="load()"
    />

    <md-chip-set v-if="merchantId" data-testid="admin-orders-filters" :aria-label="t(`${PAGE}.filtersLabel`)">
      <md-input-chip
        data-testid="admin-orders-filter-merchant"
        :label="merchantFilterLabel"
        remove-only
        :aria-label-remove="t(`${PAGE}.removeFilter`)"
        @remove.prevent="clearMerchant"
      />
    </md-chip-set>

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="orderNo ? t(`${PAGE}.notFound`, { orderNo }) : t(`${PAGE}.empty`)"
      :row-key="row => row.id"
      data-testid="admin-orders-table"
    >
      <template #cell-order="{ row }">
        <div class="min-w-0">
          <NuxtLink
            :to="`/admin/commerce/orders/${(row as Order).id}`"
            class="font-mono text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
          >
            {{ (row as Order).orderNo }}
          </NuxtLink>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ time((row as Order).createdAt) }}</p>
        </div>
      </template>

      <template #cell-merchant="{ row }">
        <span class="flex min-w-0 items-center gap-2 text-sm">
          <MerchantAvatar :src="(row as Order).merchantAvatarUrl" :name="(row as Order).merchantName" size="sm" />
          <span class="line-clamp-1">{{ (row as Order).merchantName ?? t('admin.commerce.unknownMerchant', { id: (row as Order).merchantId }) }}</span>
        </span>
      </template>

      <template #cell-items="{ row }">
        <span class="line-clamp-2 text-sm">{{ itemsLabel(row as Order) }}</span>
      </template>

      <template #cell-buyer="{ row }">
        <NuxtLink
          :to="`/admin/users/${(row as Order).buyerUserId}`"
          class="text-xs text-[var(--md-sys-color-primary)] hover:underline"
        >
          {{ t('admin.commerce.userId', { id: (row as Order).buyerUserId }) }}
        </NuxtLink>
      </template>

      <template #cell-total="{ row }">
        <p class="text-sm tabular-nums">{{ totalLabel(row as Order) }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ (row as Order).paymentMethod ? t(`admin.commerce.paymentMethod.${(row as Order).paymentMethod}`) : t(`${PAGE}.unpaid`) }}
        </p>
      </template>

      <template #cell-status="{ row }">
        <AdminCommerceStatus kind="order" :status="(row as Order).status" />
      </template>

      <template #cell-actions="{ row }">
        <NuxtLink
          :to="`/admin/commerce/orders/${(row as Order).id}`"
          :data-testid="`admin-orders-view-${(row as Order).id}`"
          class="text-sm font-medium text-[var(--md-sys-color-primary)] hover:underline"
        >
          {{ t(`${PAGE}.view`) }}
        </NuxtLink>
      </template>
    </DataTable>

    <Pagination
      v-if="totalPages > 1"
      :model-value="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @update:model-value="load($event)"
    />
  </section>
</template>
