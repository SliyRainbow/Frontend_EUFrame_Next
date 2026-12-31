<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 我的售后：买家申请过的退款与退货，新的在前。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区；它与「我的订单」并成左栏的一项，
 * 主区顶上的标签切换两页。售后总是从某张订单发起的，所以这里只列、不给申请入口——申请在订单详情里。
 * 每张卡片说清楚这一步在等谁、期限是什么时候，点进去处理。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import EmptyState from '../../../components/ui/EmptyState.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { fetchMyAfterSales } from '../../../features/commerce/api/afterSale'
import type { AfterSale } from '../../../features/commerce/model/afterSale'
import {
  afterSaleDeadlineHint,
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../../features/commerce/presentation/afterSale'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.afterSales.title'), robots: 'noindex,nofollow' })

const PAGE_SIZE = 20

const afterSales = ref<AfterSale[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
/** 首屏判据用 loaded 而不是 pending：SSR 阶段 onMounted 还没跑，用 pending 判会先画成「没有售后」。 */
const loaded = ref(false)
const loadFailed = ref(false)
const { sessionKey, isAuthenticated } = useAuthSession()
const reads = useRequestScope(computed(() => JSON.stringify([sessionKey.value, page.value])))
watch(sessionKey, () => {
  afterSales.value = []
  page.value = 1
  totalPages.value = totalElements.value = 0
  pending.value = loaded.value = loadFailed.value = false
}, { flush: 'sync' })
watch(sessionKey, () => { if (isAuthenticated.value) void load() })

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchMyAfterSales({ page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    afterSales.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
    loaded.value = true
  } catch (error) {
    // 页面自己画了重试块，不再弹全局提示
    if (error instanceof ApiError) error.silent = true
    if (!request.current()) return
    loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function changePage(next: number) {
  page.value = next
  void load()
}

onMounted(() => { void load() })
</script>

<template>
  <div data-testid="after-sales-page" class="flex flex-col gap-4">
    <h1 class="sr-only">
      {{ t('pages.afterSales.title') }}
    </h1>

    <section v-if="loadFailed || !loaded || !afterSales.length" class="ef-account-panel p-5 sm:p-6">
      <LoadErrorState v-if="loadFailed" data-testid="after-sales-error" :message="t('pages.afterSales.loadFailed')" :pending="pending || undefined" retry-test-id="after-sales-retry" @retry="load" />
      <div v-else-if="!loaded" data-testid="after-sales-skeleton" class="space-y-3" aria-hidden="true">
        <div v-for="index in 3" :key="index" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
      </div>
      <EmptyState v-else plain icon="i-lucide-undo-2" :message="t('pages.afterSales.empty')" />
    </section>

    <section v-if="loaded && !loadFailed && afterSales.length" class="space-y-4">
      <article
        v-for="afterSale in afterSales"
        :key="afterSale.id"
        :data-testid="`after-sales-card-${afterSale.id}`"
        class="ef-account-panel group relative overflow-hidden transition hover:ring-1 hover:ring-[var(--md-sys-color-primary)]/25"
      >
        <!-- 整卡可点：盖住整张卡片的链接（真标签，见 ContentRecommendationCard），不必把卡片内容包进链接里 -->
        <NuxtLink
          :to="`/account/after-sales/${afterSale.id}`"
          :data-testid="`after-sales-detail-${afterSale.id}`"
          class="absolute inset-0 z-10 rounded-[var(--md-sys-shape-extra-large)]"
          :aria-label="t('pages.afterSales.orderNo', { no: afterSale.orderNo })"
        />
        <header class="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-5 py-3.5 text-sm dark:border-slate-800">
          <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ afterSale.merchantName ?? t('pages.afterSales.unknownShop') }}</span>
          <span class="hidden text-slate-300 dark:text-slate-700 sm:inline" aria-hidden="true">·</span>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.afterSales.orderNoLabel') }} <span class="font-mono tabular-nums">{{ afterSale.orderNo }}</span></span>
          <span
            :data-testid="`after-sales-status-${afterSale.id}`"
            class="ml-auto inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :class="afterSaleStatusTone(afterSale.status)"
          >
            {{ afterSaleStatusLabel(afterSale.status, 'buyer', t) }}
          </span>
        </header>

        <div class="space-y-2.5 px-5 py-4">
          <p class="line-clamp-2 break-words text-sm text-[var(--md-sys-color-on-surface)]">
            <span class="font-semibold">{{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }}</span> · <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ afterSale.reason }}</span>
          </p>
          <p
            v-if="afterSaleDeadlineHint(afterSale, 'buyer', locale, t)"
            :data-testid="`after-sales-deadline-${afterSale.id}`"
            class="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          >
            <UIcon name="i-lucide-clock" class="size-3.5 shrink-0" />
            <span>{{ afterSaleDeadlineHint(afterSale, 'buyer', locale, t) }}</span>
          </p>
        </div>

        <footer class="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 text-sm dark:border-slate-800">
          <time class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
          <div class="ml-auto flex items-center gap-4">
            <span class="text-base font-bold tabular-nums text-[var(--md-sys-color-primary)]">{{ refundValueLabel(afterSaleRefundValue(afterSale), t) }}</span>
            <span class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-sys-color-primary)] transition group-hover:translate-x-0.5" aria-hidden="true">
              {{ t('pages.afterSales.detail') }}<UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </span>
          </div>
        </footer>
      </article>
    </section>

    <div v-if="totalPages > 1" class="ef-account-panel px-5 py-3.5">
      <PaginationBar
        embedded
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="changePage"
      />
    </div>
  </div>
</template>
