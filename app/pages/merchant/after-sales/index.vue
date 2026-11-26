<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 商户平台 · 售后：买家的退款与退货申请。
 *
 * 分栏即店主的处理动线：先「待答复」（48 小时不答复视为同意），再「待确认收货」（买家已寄回），
 * 最后才是全部。筛选走服务端，与订单页同理——要处理的往往不在第一页。
 * 两个待办栏带上数量，与侧栏角标读同一份计数。
 *
 * 「这一张要不要我动手」只看 model 的 merchantCanAnswer / merchantCanReceiveReturn，
 * 店铺还能不能履约看工作台的 canFulfilOrders（被暂停的店照样要答复售后，关闭的不能）。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import { useMerchantAfterSaleSummary } from '../../../composables/commerce/useMerchantAfterSaleSummary'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { fetchMerchantAfterSales } from '../../../features/commerce/api/merchant-after-sale'
import {
  merchantCanAnswer,
  merchantCanReceiveReturn,
  type AfterSale,
  type AfterSaleStatus
} from '../../../features/commerce/model/after-sale'
import {
  afterSaleDeadlineHint,
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../../features/commerce/presentation/after-sale'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t, locale } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const merchant = useMerchantWorkspace()
const summary = useMerchantAfterSaleSummary()

type Filter = Extract<AfterSaleStatus, 'REQUESTED' | 'RETURN_SHIPPED'> | null
/** 顺序即处理动线；null 是「全部」。 */
const FILTERS: Filter[] = ['REQUESTED', 'RETURN_SHIPPED', null]
const PAGE_SIZE = 20

const status = ref<Filter>('REQUESTED')
const afterSales = ref<AfterSale[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
/** 首屏判据用 loaded 而不是 pending（SSR 阶段 onMounted 还没跑，与站内其它列表同一约定）。 */
const loaded = ref(false)
const failed = ref(false)
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const reads = useRequestScope(identity)
watch(identity, () => {
  afterSales.value = []
  totalPages.value = totalElements.value = 0
  pending.value = loaded.value = failed.value = false
}, { flush: 'sync' })
watch(sessionKey, () => { if (isAuthenticated.value) void refresh() })

function filterKey(filter: Filter): string {
  return (filter ?? 'all').toLowerCase()
}

function filterLabel(filter: Filter): string {
  const label = t(`merchant.afterSales.filters.${filterKey(filter)}`)
  const count = filter ? summary.todo.value[filter] : 0
  return count > 0 ? t('merchant.afterSales.filterWithCount', { label, count }) : label
}

async function refresh() {
  const request = reads.begin(true)
  pending.value = true
  failed.value = false
  try {
    const result = await fetchMerchantAfterSales({ status: status.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    afterSales.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
    loaded.value = true
  } catch (error) {
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function selectFilter(next: Filter, event: Event) {
  if (status.value === next) {
    const chip = event.currentTarget as (HTMLElement & { selected?: boolean }) | null
    if (chip) chip.selected = true
    return
  }
  filterBy(next)
}

/** 换栏回到第一页——留在第 3 页看另一栏大概率是空的。 */
function filterBy(next: Filter) {
  status.value = next
  page.value = 1
  void refresh()
}

function changePage(next: number) {
  page.value = next
  void refresh()
}

/** 这一张要不要店主动手：要的给「去处理」，其余只是「查看」。 */
function needsAction(afterSale: AfterSale): boolean {
  return merchant.canFulfilOrders.value && (merchantCanAnswer(afterSale) || merchantCanReceiveReturn(afterSale))
}

const emptyMessage = computed(() => t(`merchant.afterSales.empty.${filterKey(status.value)}`))

onMounted(() => {
  // 通知、角标带着 ?status= 进来时落到对应栏；ALL 是「全部」
  const requested = String(route.query.status ?? '').toUpperCase()
  status.value = requested === 'ALL' ? null : FILTERS.find(candidate => candidate === requested) ?? 'REQUESTED'
  void refresh()
  void summary.refresh()
})

useSeo({ title: () => t('merchant.afterSales.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-after-sales-page" class="space-y-5">
    <PageHeader icon="i-lucide-heart-handshake" :title="t('merchant.afterSales.title')" :description="t('merchant.afterSales.description')" />

    <MerchantSuspendedNotice />

    <div class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5">
      <div data-testid="merchant-after-sales-filters" class="flex flex-wrap gap-2">
        <md-filter-chip
          v-for="filter in FILTERS"
          :key="filterKey(filter)"
          :data-testid="`merchant-after-sales-filter-${filterKey(filter)}`"
          :label="filterLabel(filter)"
          :selected="status === filter || undefined"
          @click="selectFilter(filter, $event)"
        />
      </div>
      <span v-if="loaded && !failed" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.common.totalCount', { count: totalElements }) }}
      </span>
    </div>

    <LoadErrorState v-if="failed" :message="t('common.loadFailed')" retry-test-id="merchant-after-sales-retry" @retry="refresh" />
    <div v-else-if="!loaded" data-testid="merchant-after-sales-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-32 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState v-else-if="!afterSales.length" data-testid="merchant-after-sales-empty" icon="i-lucide-shield-check" :message="emptyMessage" />

    <div v-else class="space-y-3">
      <article
        v-for="afterSale in afterSales"
        :key="afterSale.id"
        :data-testid="`merchant-after-sale-${afterSale.id}`"
        class="space-y-2.5 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ afterSale.orderNo }}</span>
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }}
            </span>
            <span
              :data-testid="`merchant-after-sale-status-${afterSale.id}`"
              class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              :class="afterSaleStatusTone(afterSale.status)"
            >
              {{ afterSaleStatusLabel(afterSale.status, 'merchant', t) }}
            </span>
          </div>
          <span class="text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ refundValueLabel(afterSaleRefundValue(afterSale), t) }}</span>
        </div>
        <p class="line-clamp-2 break-words text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.afterSales.reasonLine', { reason: afterSale.reason }) }}
        </p>
        <p
          v-if="afterSaleDeadlineHint(afterSale, 'merchant', locale, t)"
          :data-testid="`merchant-after-sale-deadline-${afterSale.id}`"
          class="text-xs font-medium text-[var(--md-custom-color-warning)]"
        >
          {{ afterSaleDeadlineHint(afterSale, 'merchant', locale, t) }}
        </p>
        <div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
          <NuxtLink
            :to="`/merchant/after-sales/${afterSale.id}`"
            :data-testid="`merchant-after-sale-open-${afterSale.id}`"
            :class="[
              'inline-flex h-9 items-center rounded-full px-4 text-sm font-medium transition',
              needsAction(afterSale)
                ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90'
                : 'text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container)]'
            ]"
          >
            {{ needsAction(afterSale) ? t('merchant.afterSales.open') : t('merchant.afterSales.view') }}
          </NuxtLink>
        </div>
      </article>

      <PaginationBar
        v-if="totalPages > 1"
        data-testid="merchant-after-sales-pagination"
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="changePage"
      />
    </div>
  </section>
</template>
