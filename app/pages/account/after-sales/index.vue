<script setup lang="ts">
/**
 * 我的售后：买家申请过的退款与退货，新的在前。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区；它与「我的订单」并成左栏的一项，
 * 主区顶上的标签切换两页。售后总是从某张订单发起的，所以这里只列、不给申请入口——申请在订单详情里。
 * 每张卡片说清楚这一步在等谁、期限是什么时候，点进去处理。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import EmptyState from '../../../components/content/common/EmptyState.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { fetchMyAfterSales } from '../../../features/commerce/api/after-sale'
import type { AfterSale } from '../../../features/commerce/model/after-sale'
import {
  afterSaleDeadlineHint,
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../../features/commerce/presentation/after-sale'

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
  <div data-testid="after-sales-page">
    <header class="space-y-1">
      <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">{{ t('pages.afterSales.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.afterSales.description') }}</p>
    </header>

    <div
      v-if="loadFailed"
      role="alert"
      data-testid="after-sales-error"
      class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] p-5"
    >
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.afterSales.loadFailed') }}</p>
      <md-filled-tonal-button data-testid="after-sales-retry" :disabled="pending || undefined" @click="load">{{ t('common.retry') }}</md-filled-tonal-button>
    </div>

    <div v-else-if="!loaded" data-testid="after-sales-skeleton" class="mt-4 space-y-3" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState v-else-if="!afterSales.length" :message="t('pages.afterSales.empty')" />

    <section v-else class="mt-4 space-y-3">
      <article
        v-for="afterSale in afterSales"
        :key="afterSale.id"
        :data-testid="`after-sales-card-${afterSale.id}`"
        class="relative rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-4 transition hover:border-[var(--md-sys-color-primary)]"
      >
        <!-- 整卡可点：盖住整张卡片的链接（真标签，见 ContentRecommendationCard），不必把卡片内容包进链接里 -->
        <NuxtLink
          :to="`/account/after-sales/${afterSale.id}`"
          :data-testid="`after-sales-detail-${afterSale.id}`"
          class="absolute inset-0 rounded-[var(--md-sys-shape-large)]"
          :aria-label="t('pages.afterSales.orderNo', { no: afterSale.orderNo })"
        />
        <header class="flex flex-wrap items-center gap-2 text-sm">
          <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.afterSales.orderNo', { no: afterSale.orderNo }) }}</span>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ afterSale.merchantName ?? t('pages.afterSales.unknownShop') }}</span>
          <span
            :data-testid="`after-sales-status-${afterSale.id}`"
            class="ml-auto inline-flex rounded-full px-2 py-0.5 text-xs font-semibold"
            :class="afterSaleStatusTone(afterSale.status)"
          >
            {{ afterSaleStatusLabel(afterSale.status, 'buyer', t) }}
          </span>
        </header>
        <p class="mt-2 line-clamp-2 break-words text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }} · {{ afterSale.reason }}
        </p>
        <p
          v-if="afterSaleDeadlineHint(afterSale, 'buyer', locale, t)"
          :data-testid="`after-sales-deadline-${afterSale.id}`"
          class="mt-1.5 text-xs text-amber-700 dark:text-amber-300"
        >
          {{ afterSaleDeadlineHint(afterSale, 'buyer', locale, t) }}
        </p>
        <footer class="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ refundValueLabel(afterSaleRefundValue(afterSale), t) }}</span>
          <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
          <span class="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)]" aria-hidden="true">
            {{ t('pages.afterSales.detail') }}<UIcon name="i-lucide-chevron-right" class="size-3.5" />
          </span>
        </footer>
      </article>
    </section>

    <PaginationBar
      v-if="totalPages > 1"
      class="mt-4"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="changePage"
    />
  </div>
</template>
