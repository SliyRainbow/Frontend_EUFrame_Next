<script setup lang="ts">
/**
 * 评价处置台：巡检全站商品评价，支持按可见状态、重点分档（差评 / 带晒图）、关键词、
 * 指定买家或指定商品快速筛查，并执行违规评价屏蔽与解除屏蔽。
 *
 * 平台对评价只有屏蔽权，没有删除与修改——改写买家的原话比删掉它更糟，
 * 删除又会让买家以为评价「丢了」。屏蔽后评价从商品页消失、不计入评分汇总，
 * 作者本人在订单里能看到「已被屏蔽」及此处填写的理由，因此理由必填。
 *
 * 匿名只对公众匿名：处置台始终展示真实买家并标出「匿名」，便于识别恶意刷评账号。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import AdminUserAvatar from '../../../components/admin/AdminUserAvatar.vue'
import EvaluationHideDialog from '../../../components/admin/commerce/EvaluationHideDialog.vue'
import SmileyText from '../../../components/common/SmileyText.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import EvaluationStars from '../../../components/commerce/EvaluationStars.vue'
import EvaluationPhotos from '../../../components/commerce/EvaluationPhotos.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { safeImageUrl } from '../../../utils/safe-url'
import { isValidId, routeParamId } from '../../../utils/id'
import {
  fetchAdminEvaluations,
  hideEvaluation,
  unhideEvaluation
} from '../../../features/commerce/api/evaluation-moderation'
import { formatEvaluationDate } from '../../../features/commerce/presentation/evaluation'
import type {
  EvaluationModerationFocus,
  EvaluationVisibility,
  ModerationEvaluation
} from '../../../features/commerce/model/evaluation'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const NS = 'admin.evaluations'
const VISIBILITY_TABS: readonly EvaluationVisibility[] = ['all', 'visible', 'hidden']
const FOCUS_OPTIONS: readonly EvaluationModerationFocus[] = ['all', 'negative', 'with_images']
const PAGE_SIZE = 20

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

useSeo({ title: () => t(`${NS}.title`), robots: 'noindex,nofollow' })

function parseVisibilityQuery(raw: unknown): EvaluationVisibility {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === 'visible' || value === 'hidden' ? value : 'all'
}

function parseFocusQuery(raw: unknown): EvaluationModerationFocus {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === 'negative' || value === 'with_images' ? value : 'all'
}

function parseIdQuery(raw: unknown): string {
  const candidate = routeParamId(raw as string | string[] | undefined)
  return isValidId(candidate) ? candidate : ''
}

function parseKeywordQuery(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' ? value.trim() : ''
}

const visibility = ref<EvaluationVisibility>(parseVisibilityQuery(route.query.visibility))
const focus = ref<EvaluationModerationFocus>(parseFocusQuery(route.query.focus))
const keyword = ref<string>(parseKeywordQuery(route.query.keyword))
const keywordInput = ref<string>(keyword.value)
const productId = ref<string>(parseIdQuery(route.query.productId))
const authorUserId = ref<string>(parseIdQuery(route.query.userId))

/** 记住最近一次点选筛选时的商品标题与买家昵称，使筛选条件胶囊始终可读 */
const rememberedProductNames = ref<Record<string, string>>({})
const rememberedUserNames = ref<Record<string, string>>({})

const rows = ref<ModerationEvaluation[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
/** 正在处置的评价 id：只禁用那一行的按钮，不锁整张表。 */
const busyId = ref<string | null>(null)
const hiding = ref<ModerationEvaluation | null>(null)

const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([
  sessionKey.value,
  visibility.value,
  focus.value,
  keyword.value,
  productId.value,
  authorUserId.value,
  page.value
]))
const writes = useRequestScope(sessionKey)

watch(sessionKey, () => {
  rows.value = []
  totalPages.value = 0
  totalElements.value = 0
  page.value = 1
  pending.value = false
  loadFailed.value = false
  busyId.value = null
  hiding.value = null
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() =>
  VISIBILITY_TABS.map(key => ({
    key,
    label: t(`${NS}.visibility.${key}`)
  }))
)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'evaluation', label: t(`${NS}.columns.evaluation`) },
  { key: 'author', label: t(`${NS}.columns.author`), width: '12.5rem' },
  { key: 'product', label: t(`${NS}.columns.product`), width: '15.5rem' },
  { key: 'status', label: t(`${NS}.columns.status`), width: '13.5rem' },
  { key: 'actions', label: t(`${NS}.columns.actions`), width: '7.5rem', align: 'right' }
])

const productFilterLabel = computed(() => {
  if (!productId.value) return ''
  const title = rememberedProductNames.value[productId.value]
  return t(`${NS}.filters.product`, { name: title || `#${productId.value}` })
})

const userFilterLabel = computed(() => {
  if (!authorUserId.value) return ''
  const name = rememberedUserNames.value[authorUserId.value]
  return t(`${NS}.filters.user`, { name: name ? `${name} (UID ${authorUserId.value})` : `UID ${authorUserId.value}` })
})

function rememberLabels(items: ModerationEvaluation[]) {
  const nextProducts = { ...rememberedProductNames.value }
  const nextUsers = { ...rememberedUserNames.value }
  for (const item of items) {
    if (item.productTitle) nextProducts[item.productId] = item.productTitle
    if (item.authorName) nextUsers[item.authorUserId] = item.authorName
  }
  rememberedProductNames.value = nextProducts
  rememberedUserNames.value = nextUsers
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function syncQueryToRoute() {
  if (!router?.replace) return
  void router.replace({
    query: {
      ...route.query,
      visibility: visibility.value === 'all' ? undefined : visibility.value,
      focus: focus.value === 'all' ? undefined : focus.value,
      keyword: keyword.value || undefined,
      productId: productId.value || undefined,
      userId: authorUserId.value || undefined
    }
  })
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAdminEvaluations({
      visibility: visibility.value,
      focus: focus.value,
      keyword: keyword.value || undefined,
      productId: productId.value || undefined,
      authorUserId: authorUserId.value || undefined,
      page: page.value,
      size: PAGE_SIZE
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    rememberLabels(result.content)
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

function applyFilterChange() {
  page.value = 1
  syncQueryToRoute()
  void load()
}

function switchVisibility(next: string) {
  const parsed = parseVisibilityQuery(next)
  if (visibility.value === parsed) return
  visibility.value = parsed
  applyFilterChange()
}

function switchFocus(next: EvaluationModerationFocus) {
  if (focus.value === next) return
  focus.value = next
  applyFilterChange()
}

function onSearch(value: string) {
  const trimmed = value.trim()
  keywordInput.value = trimmed
  if (keyword.value === trimmed && page.value === 1) {
    void load()
    return
  }
  keyword.value = trimmed
  applyFilterChange()
}

function filterByProduct(id: string, title?: string | null) {
  if (id && title) {
    rememberedProductNames.value = { ...rememberedProductNames.value, [id]: title }
  }
  productId.value = id
  applyFilterChange()
}

function filterByUser(id: string, name?: string | null) {
  if (id && name) {
    rememberedUserNames.value = { ...rememberedUserNames.value, [id]: name }
  }
  authorUserId.value = id
  applyFilterChange()
}

function changePage(next: number) {
  page.value = next
  void load()
}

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
}

async function confirmHide(reasonText: string) {
  const target = hiding.value
  const text = reasonText.trim()
  if (!target || !text) return
  const changed = await dispatch(target, signal => hideEvaluation(target.id, text, { apiBase, signal }), `${NS}.hidden`)
  if (changed && hiding.value === target) hiding.value = null
}

function unhide(row: ModerationEvaluation) {
  void dispatch(row, signal => unhideEvaluation(row.id, { apiBase, signal }), `${NS}.unhidden`)
}

function productCover(row: ModerationEvaluation): string {
  return row.productCoverUrl ? safeImageUrl(row.productCoverUrl) : ''
}

function moderatorLabel(row: ModerationEvaluation): string {
  if (row.hiddenByName) return row.hiddenByName
  return row.hiddenBy ? `UID ${row.hiddenBy}` : '—'
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-evaluations-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-star"
      :title="t(`${NS}.title`)"
      :description="t(`${NS}.description`)"
    />

    <AdminListToolbar
      test-id="admin-evaluations-toolbar"
      :tabs="tabs"
      :active-key="visibility"
      :tabs-label="t(`${NS}.tabsLabel`)"
      :count-label="t(`${NS}.totalCount`, { count: totalElements })"
      :pending="pending"
      searchable
      :search-value="keywordInput"
      :search-placeholder="t(`${NS}.searchPlaceholder`)"
      @update:active-key="switchVisibility"
      @update:search-value="keywordInput = $event"
      @search="onSearch"
      @refresh="load"
    >
      <template #extra>
        <!-- 巡检重点快筛胶囊：使用 Material Web md-filter-chip 保持后台控件统一 -->
        <md-chip-set
          :aria-label="t(`${NS}.focusLabel`)"
          class="evaluation-focus-chips hidden xl:flex"
        >
          <md-filter-chip
            v-for="option in FOCUS_OPTIONS"
            :key="option"
            :data-testid="`admin-evaluations-focus-${option}`"
            :label="t(`${NS}.focus.${option}`)"
            :selected="focus === option || undefined"
            @click.prevent="switchFocus(option)"
          />
        </md-chip-set>
      </template>
    </AdminListToolbar>

    <!-- 窄屏下的重点巡检分档补充条 -->
    <md-chip-set
      :aria-label="t(`${NS}.focusLabel`)"
      class="evaluation-focus-chips flex xl:hidden"
    >
      <md-filter-chip
        v-for="option in FOCUS_OPTIONS"
        :key="option"
        :label="t(`${NS}.focus.${option}`)"
        :selected="focus === option || undefined"
        @click.prevent="switchFocus(option)"
      />
    </md-chip-set>

    <!-- 指定商品 / 指定买家的上下文筛选条件条 -->
    <div
      v-if="productId || authorUserId"
      data-testid="admin-evaluations-active-filters"
      class="flex flex-wrap items-center gap-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
        <UIcon name="i-lucide-filter" class="size-3.5" />
        {{ t(`${NS}.filters.label`) }}
      </span>
      <md-chip-set :aria-label="t(`${NS}.filters.label`)">
        <md-input-chip
          v-if="productId"
          data-testid="admin-evaluations-filter-chip-product"
          :label="productFilterLabel"
          remove-only
          :aria-label-remove="t(`${NS}.filters.remove`)"
          @remove.prevent="filterByProduct('')"
        />
        <md-input-chip
          v-if="authorUserId"
          data-testid="admin-evaluations-filter-chip-user"
          :label="userFilterLabel"
          remove-only
          :aria-label-remove="t(`${NS}.filters.remove`)"
          @remove.prevent="filterByUser('')"
        />
      </md-chip-set>
    </div>

    <LoadErrorState
      v-if="loadFailed && !rows.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load"
    />

    <DataTable
      v-else
      data-testid="admin-evaluations-table"
      :columns="columns"
      :rows="rows"
      :loading="pending && !rows.length"
      :refreshing="pending && rows.length > 0"
      :empty-text="t(`${NS}.empty`)"
      :row-key="row => (row as ModerationEvaluation).id"
    >
      <!-- 评价内容列：星级分值、发表时间、来源标记、正文、晒图及缩进的掌柜回复卡片 -->
      <template #cell-evaluation="{ row }">
        <div class="min-w-[260px] space-y-2 py-2">
          <div class="flex flex-wrap items-center gap-2">
            <EvaluationStars :score="(row as ModerationEvaluation).score" />
            <span
              class="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
              :class="(row as ModerationEvaluation).score <= 2
                ? 'bg-[var(--md-sys-color-error-container)]/65 text-[var(--md-sys-color-on-error-container)]'
                : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'"
            >
              {{ (row as ModerationEvaluation).score }}.0
            </span>
            <time
              :datetime="(row as ModerationEvaluation).createdAt"
              class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ formatEvaluationDate((row as ModerationEvaluation).createdAt, locale) }}
            </time>
            <AdminStatusBadge
              v-if="(row as ModerationEvaluation).systemDefault"
              size="sm"
              tone="neutral"
              :label="t(`${NS}.systemDefault`)"
              :data-testid="`admin-evaluation-default-${(row as ModerationEvaluation).id}`"
            />
            <AdminStatusBadge
              v-if="(row as ModerationEvaluation).orderLineId === null && !(row as ModerationEvaluation).systemDefault"
              size="sm"
              tone="neutral"
              :label="t(`${NS}.imported`)"
            />
          </div>

          <p
            v-if="(row as ModerationEvaluation).content"
            class="m-0 line-clamp-4 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]"
          >
            <SmileyText :text="(row as ModerationEvaluation).content!" />
          </p>
          <p v-else class="m-0 text-xs italic text-[var(--md-sys-color-outline)]">
            {{ (row as ModerationEvaluation).systemDefault ? t(`${NS}.systemDefaultPlaceholder`) : t(`${NS}.noContent`) }}
          </p>

          <EvaluationPhotos :urls="(row as ModerationEvaluation).imageUrls" />

          <!-- 掌柜回复：独立缩进引用块，清晰区分买家原话与商家答复 -->
          <div
            v-if="(row as ModerationEvaluation).replyContent"
            data-testid="admin-evaluation-merchant-reply"
            class="rounded-xl border-l-2 border-[var(--md-sys-color-primary)]/60 bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 text-xs"
          >
            <div class="flex flex-wrap items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-store" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
              <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(`${NS}.merchantReplyLabel`) }}</span>
              <time
                v-if="(row as ModerationEvaluation).repliedAt"
                :datetime="(row as ModerationEvaluation).repliedAt!"
                class="tabular-nums opacity-80"
              >
                · {{ formatEvaluationDate((row as ModerationEvaluation).repliedAt!, locale) }}
              </time>
            </div>
            <p class="m-0 mt-1 line-clamp-3 whitespace-pre-line break-words leading-5 text-[var(--md-sys-color-on-surface-variant)]">
              <SmileyText :text="(row as ModerationEvaluation).replyContent!" />
            </p>
          </div>
        </div>
      </template>

      <!-- 买家列：无下划线头像胶囊链接 + 匿名标识 + 悬停「只看 TA 的评价」 -->
      <template #cell-author="{ row }">
        <div class="evaluation-entity-cell flex min-w-0 items-center justify-between gap-1.5 py-1">
          <div class="min-w-0 flex-1 space-y-1">
            <NuxtLink
              v-if="(row as ModerationEvaluation).authorUserId"
              :to="`/admin/users/${(row as ModerationEvaluation).authorUserId}`"
              class="group/buyer inline-flex min-w-0 max-w-full items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
            >
              <AdminUserAvatar
                :src="(row as ModerationEvaluation).authorAvatar"
                :name="(row as ModerationEvaluation).authorName || `UID ${(row as ModerationEvaluation).authorUserId}`"
                size="sm"
                :muted="!(row as ModerationEvaluation).authorName"
              />
              <div class="min-w-0">
                <span class="block truncate text-sm font-medium leading-tight">
                  {{ (row as ModerationEvaluation).authorName ?? t(`${NS}.authorUnknown`) }}
                </span>
                <span class="block font-mono text-[11px] leading-tight text-[var(--md-sys-color-on-surface-variant)]">
                  UID {{ (row as ModerationEvaluation).authorUserId }}
                </span>
              </div>
            </NuxtLink>

            <div v-if="(row as ModerationEvaluation).anonymous" class="pl-1">
              <span
                :data-testid="`admin-evaluation-anonymous-${(row as ModerationEvaluation).id}`"
                class="inline-flex items-center gap-1 rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]"
              >
                <UIcon name="i-lucide-venetian-mask" class="size-3" />
                {{ t(`${NS}.anonymous`) }}
              </span>
            </div>
          </div>

          <md-icon-button
            v-if="authorUserId !== (row as ModerationEvaluation).authorUserId"
            class="evaluation-quick-filter shrink-0"
            :data-testid="`admin-evaluations-only-user-${(row as ModerationEvaluation).id}`"
            :aria-label="t(`${NS}.onlyThisBuyer`)"
            :title="t(`${NS}.onlyThisBuyer`)"
            @click="filterByUser((row as ModerationEvaluation).authorUserId, (row as ModerationEvaluation).authorName)"
          >
            <UIcon name="i-lucide-filter" class="size-4" />
          </md-icon-button>
        </div>
      </template>

      <!-- 所评商品列：圆角缩略图 + 无下划线外链标题 + 规格说明 + 悬停「只看这件商品」 -->
      <template #cell-product="{ row }">
        <div class="evaluation-entity-cell flex min-w-0 items-center justify-between gap-1.5 py-1">
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <div class="size-11 shrink-0 overflow-hidden rounded-xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-low)]">
              <img
                v-if="productCover(row as ModerationEvaluation)"
                :src="productCover(row as ModerationEvaluation)"
                alt=""
                loading="lazy"
                decoding="async"
                class="size-full object-cover"
              >
              <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
                <UIcon name="i-lucide-shopping-bag" class="size-4" />
              </div>
            </div>

            <div class="min-w-0 flex-1">
              <NuxtLink
                :to="`/market/${(row as ModerationEvaluation).productId}`"
                target="_blank"
                class="group/product inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-1.5 py-0.5 -ml-1.5 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
              >
                <span class="line-clamp-2 min-w-0">
                  {{ (row as ModerationEvaluation).productTitle ?? t(`${NS}.productId`, { id: (row as ModerationEvaluation).productId }) }}
                </span>
                <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-transform group-hover/product:translate-x-0.5 group-hover/product:-translate-y-0.5 group-hover/product:text-[var(--md-sys-color-primary)]" />
              </NuxtLink>
              <p v-if="(row as ModerationEvaluation).skuName" class="m-0 mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('pages.market.evaluations.sku', { name: (row as ModerationEvaluation).skuName }) }}
              </p>
            </div>
          </div>

          <md-icon-button
            v-if="productId !== (row as ModerationEvaluation).productId"
            class="evaluation-quick-filter shrink-0"
            :data-testid="`admin-evaluations-only-product-${(row as ModerationEvaluation).id}`"
            :aria-label="t(`${NS}.onlyThisProduct`)"
            :title="t(`${NS}.onlyThisProduct`)"
            @click="filterByProduct((row as ModerationEvaluation).productId, (row as ModerationEvaluation).productTitle)"
          >
            <UIcon name="i-lucide-filter" class="size-4" />
          </md-icon-button>
        </div>
      </template>

      <!-- 状态与处置审计列 -->
      <template #cell-status="{ row }">
        <div v-if="(row as ModerationEvaluation).hiddenAt" class="space-y-1.5 py-1 text-xs">
          <AdminStatusBadge size="sm" tone="danger" :label="t(`${NS}.visibility.hidden`)" />
          <p v-if="(row as ModerationEvaluation).hiddenReason" class="m-0 line-clamp-2 break-words font-medium text-[var(--md-sys-color-on-surface)]">
            {{ (row as ModerationEvaluation).hiddenReason }}
          </p>
          <p class="m-0 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${NS}.hiddenByActor`, { actor: moderatorLabel(row as ModerationEvaluation), date: formatEvaluationDate((row as ModerationEvaluation).hiddenAt!, locale) }) }}
          </p>
        </div>
        <AdminStatusBadge v-else size="sm" tone="success" :label="t(`${NS}.visibility.visible`)" />
      </template>

      <!-- 操作列 -->
      <template #cell-actions="{ row }">
        <md-text-button
          v-if="(row as ModerationEvaluation).hiddenAt"
          type="button"
          :data-testid="`admin-evaluations-unhide-${(row as ModerationEvaluation).id}`"
          :disabled="busyId !== null || undefined"
          @click="unhide(row as ModerationEvaluation)"
        >
          <UIcon slot="icon" name="i-lucide-eye" class="size-4" />
          {{ t(`${NS}.unhide`) }}
        </md-text-button>
        <md-text-button
          v-else
          type="button"
          class="evaluation-danger-action"
          :data-testid="`admin-evaluations-hide-${(row as ModerationEvaluation).id}`"
          :disabled="busyId !== null || undefined"
          @click="openHide(row as ModerationEvaluation)"
        >
          <UIcon slot="icon" name="i-lucide-eye-off" class="size-4" />
          {{ t(`${NS}.hide`) }}
        </md-text-button>
      </template>
    </DataTable>

    <PaginationBar
      v-if="totalPages > 1"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="changePage"
    />

    <EvaluationHideDialog
      :evaluation="hiding"
      :busy="busyId !== null"
      @confirm="confirmHide"
      @close="hiding = null"
    />
  </section>
</template>

<style scoped>
.evaluation-quick-filter {
  opacity: 0;
  transition: opacity 150ms ease;
}

tr:hover .evaluation-quick-filter,
.evaluation-entity-cell:focus-within .evaluation-quick-filter {
  opacity: 1;
}

@media (hover: none) {
  .evaluation-quick-filter {
    opacity: 0.75;
  }
}

.evaluation-danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
  --md-text-button-hover-icon-color: var(--md-sys-color-error);
  --md-text-button-focus-icon-color: var(--md-sys-color-error);
  --md-text-button-pressed-icon-color: var(--md-sys-color-error);
}
</style>
