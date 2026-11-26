<script setup lang="ts">
/**
 * 商城与店铺共用的商品目录，根据店铺范围及 URL 筛选条件加载。
 *
 * 首屏由 SSR 提供，后续分页使用共享列表交互；商品搜索复用顶栏入口，可见性由后端控制。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import EmptyState from '../ui/EmptyState.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import InfiniteScrollSentinel from '../content/common/InfiniteScrollSentinel.vue'
import ProductCard from './ProductCard.vue'
import ProductCardSkeleton from './ProductCardSkeleton.vue'
import StorefrontDiscovery from './StorefrontDiscovery.vue'
import { useStorefront } from '../../composables/commerce/useStorefront'
import type { StorefrontDiscoveryHandle } from '../../composables/commerce/useStorefrontDiscovery'
import { usePageLoadState } from '../../composables/ui/usePageLoadState'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { childCategories, rootCategories, type StorefrontSort } from '../../features/commerce/model/storefront'
import { storefrontCategoryIcon } from '../../features/commerce/presentation/storefront-category'

const props = defineProps<{ merchantId?: string; discovery?: StorefrontDiscoveryHandle }>()
const merchantId = computed(() => props.merchantId ?? null)
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const SORTS: readonly StorefrontSort[] = ['latest', 'price_asc', 'price_desc']

function queryValue(value: unknown): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' && raw ? raw : undefined
}

const categoryId = computed(() => queryValue(route.query.category) ?? null)
const sort = computed<StorefrontSort>(() => {
  const raw = queryValue(route.query.sort) as StorefrontSort | undefined
  return raw && SORTS.includes(raw) ? raw : 'latest'
})
const keyword = computed(() => queryValue(route.query.keyword) ?? null)
const search = ref(keyword.value ?? '')
watch(keyword, value => { search.value = value ?? '' })

const storefront = useStorefront(categoryId, sort, keyword, props.merchantId ? { merchantId } : {})
const discoveryHasContent = computed(() => {
  const data = props.discovery?.data.value
  return Boolean(data && (data.arrivals.length || data.promotions.length || data.departments.some(department => department.products.length)))
})
const pageLoad = usePageLoadState(() => [
  { key: JSON.stringify([merchantId.value, categoryId.value, sort.value, keyword.value]),
    pending: storefront.pending.value, loaded: storefront.loaded.value, error: storefront.error.value,
    hasContent: storefront.items.value.length > 0, refresh: storefront.refresh },
  ...(props.discovery ? [{ key: 'storefront-discovery', pending: props.discovery.pending.value,
    loaded: props.discovery.data.value !== null, error: props.discovery.error.value,
    hasContent: discoveryHasContent.value, refresh: () => props.discovery!.refresh() }] : [])
])
const showPartialError = computed(() => pageLoad.retrying.value || (pageLoad.hasError.value && (pageLoad.hasContent.value || pageLoad.settled.value)))

async function requestMore(continueWindow = false) {
  try {
    if (continueWindow) await storefront.continueAutoLoad()
    else await storefront.loadMore()
  } catch {
    // 分页错误已保存在信息流中，由列表下方的紧凑提示处理。
  }
}

/** 改一项筛选，其余原样保留：换分类不该把用户挑好的排序和关键词一起清掉。 */
function applyQuery(patch: Record<string, string | null>) {
  const next = { ...route.query }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key]
    else next[key] = value
  }
  void router.replace({ query: next })
}

/**
 * 子分类行锚定的根分类：选中根时是它自己；选中子分类时是它的父分类——
 * 点进子分类后子行不能消失，否则用户回不到"该根下全部"。
 */
const selectedRootId = computed(() => {
  const id = categoryId.value
  if (id === null) return null
  const current = storefront.categories.value.find((category) => category.id === id)
  return current ? (current.parentId ?? current.id) : null
})
const subcategories = computed(() =>
  selectedRootId.value ? childCategories(storefront.categories.value, selectedRootId.value) : []
)

/** 价格 chip 重复点击在升/降之间切换（对齐淘宝）；从其它排法点过来先升序。 */
function togglePriceSort() {
  applyQuery({ sort: sort.value === 'price_asc' ? 'price_desc' : 'price_asc' })
}

const priceSortLabel = computed(() => {
  const arrow = sort.value === 'price_asc' ? ' ↑' : sort.value === 'price_desc' ? ' ↓' : ''
  return t('pages.market.sort.price') + arrow
})

interface PillIndicatorRect {
  x: number
  y: number
  width: number
  height: number
}

const reducedMotion = useReducedMotion()
const categoriesRef = ref<HTMLElement | null>(null)
const sortRef = ref<HTMLElement | null>(null)
const categoryIndicator = ref<PillIndicatorRect | null>(null)
const categoryIndicatorAnimated = ref(false)
const sortIndicator = ref<PillIndicatorRect | null>(null)
const sortIndicatorAnimated = ref(false)
const shelfTransitioned = ref(false)
const shelfMotionKey = computed(() => `${categoryId.value ?? 'all'}:${sort.value}:${keyword.value ?? ''}`)

function measurePill(container: HTMLElement | null, selector: string): PillIndicatorRect | null {
  const active = container?.querySelector<HTMLElement>(selector)
  if (!container || !active || active.offsetWidth <= 0 || active.offsetHeight <= 0) return null
  return { x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight }
}

function pillIndicatorStyle(rect: PillIndicatorRect | null): Record<string, string> | undefined {
  if (!rect) return undefined
  return {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`
  }
}

function syncCategoryIndicator(animate = false) {
  const next = measurePill(categoriesRef.value, '.storefront-category--selected')
  categoryIndicatorAnimated.value = animate && categoryIndicator.value !== null && next !== null && !reducedMotion.value
  categoryIndicator.value = next
  const container = categoriesRef.value
  if (animate && container && next && container.scrollWidth > container.clientWidth + 1) {
    const targetLeft = Math.max(0, next.x - (container.clientWidth - next.width) / 2)
    container.scrollTo?.({ left: targetLeft, behavior: reducedMotion.value ? 'auto' : 'smooth' })
  }
}

function syncSortIndicator(animate = false) {
  const next = measurePill(sortRef.value, 'button[aria-pressed="true"]')
  sortIndicatorAnimated.value = animate && sortIndicator.value !== null && next !== null && !reducedMotion.value
  sortIndicator.value = next
}

let resizeObserver: ResizeObserver | undefined
function observeIndicatorContainers() {
  if (!resizeObserver) return
  resizeObserver.disconnect()
  if (categoriesRef.value) resizeObserver.observe(categoriesRef.value)
  if (sortRef.value) resizeObserver.observe(sortRef.value)
}

onMounted(() => {
  syncCategoryIndicator(false)
  syncSortIndicator(false)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      syncCategoryIndicator(false)
      syncSortIndicator(false)
    })
    observeIndicatorContainers()
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

watch([categoriesRef, sortRef], () => {
  observeIndicatorContainers()
  syncCategoryIndicator(false)
  syncSortIndicator(false)
})
watch([selectedRootId, () => storefront.categories.value.length], () => {
  void nextTick(() => syncCategoryIndicator(true))
})
watch([sort, priceSortLabel], () => {
  void nextTick(() => syncSortIndicator(true))
})
watch(shelfMotionKey, () => { shelfTransitioned.value = true })

</script>

<template>
  <div data-testid="storefront-catalog" class="storefront-catalog">
    <div v-if="pageLoad.showPageError.value" class="grid min-h-[60dvh] place-items-center">
      <LoadErrorState data-testid="market-load-error" :message="t('common.loadFailed')" :pending="pageLoad.pending.value" @retry="pageLoad.retry()" />
    </div>
    <div v-else class="storefront-catalog__content">
      <StorefrontDiscovery v-if="discovery && (discoveryHasContent || (!discovery.error.value && discovery.data.value === null))" :data="discovery.data.value" />
      <LoadErrorState v-if="showPartialError" data-testid="market-partial-error" compact :message="t('common.loadFailed')" :pending="pageLoad.pending.value" @retry="pageLoad.retry(true)" />
      <div>
        <form v-if="merchantId" class="mb-4 flex max-w-lg gap-2" role="search" :aria-label="t('pages.market.shop.search')" @submit.prevent="applyQuery({ keyword: search.trim() || null })">
          <input v-model="search" type="search" maxlength="60" :placeholder="t('pages.market.shop.search')" :aria-label="t('pages.market.shop.search')" data-testid="shop-search" class="min-w-0 flex-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-filled-tonal-button type="submit">{{ t('pages.market.shop.searchButton') }}</md-filled-tonal-button>
        </form>

        <!--
          搜索态提示条：顶栏搜完跳回来，页面上得有个地方说明"你现在看的是筛过的结果"，
          并且给一个一键回到完整货架的出口——否则买家只能靠清 URL 或后退。
        -->
        <div
          v-if="keyword"
          data-testid="market-keyword-banner"
          class="mt-4 flex flex-wrap items-center gap-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-sm"
        >
          <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <span class="min-w-0 text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.market.search.resultsFor', { keyword }) }}
          </span>
          <button
            type="button"
            data-testid="market-keyword-clear"
            class="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-[var(--md-sys-color-primary)] transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
            @click="applyQuery({ keyword: null })"
          >
            <UIcon name="i-lucide-x" class="size-3.5" />
            {{ t('pages.market.search.clear') }}
          </button>
        </div>

        <!-- 根分类一排；选中某根后它的子分类在下方出现第二排 -->
        <div
          v-if="rootCategories(storefront.categories.value).length"
          ref="categoriesRef"
          data-testid="market-categories"
          class="storefront-categories"
          :class="{ 'has-indicator': categoryIndicator !== null }"
          :aria-label="t('pages.market.home.categories')"
        >
          <span
            v-if="categoryIndicator"
            data-testid="market-category-indicator"
            aria-hidden="true"
            class="storefront-categories__indicator"
            :class="{ 'storefront-categories__indicator--animated': categoryIndicatorAnimated }"
            :style="pillIndicatorStyle(categoryIndicator)"
          />
          <button
            type="button"
            data-testid="market-category-all"
            class="storefront-category"
            :class="{ 'storefront-category--selected': categoryId === null }"
            :aria-pressed="categoryId === null"
            @click="applyQuery({ category: null })"
          ><UIcon name="i-lucide-layout-grid" class="size-4 shrink-0" aria-hidden="true" />{{ t('pages.market.filters.all') }}<md-ripple /></button>
          <button
            v-for="category in rootCategories(storefront.categories.value)"
            :key="category.id"
            type="button"
            :data-testid="`market-category-${category.slug}`"
            class="storefront-category"
            :class="{ 'storefront-category--selected': selectedRootId === category.id }"
            :aria-pressed="selectedRootId === category.id"
            @click="applyQuery({ category: category.id })"
          ><UIcon :name="storefrontCategoryIcon(category.slug)" class="size-4 shrink-0" aria-hidden="true" />{{ category.displayName }}<md-ripple /></button>
        </div>

        <div
          v-if="subcategories.length"
          :key="selectedRootId ?? 'root'"
          data-testid="market-subcategories"
          class="storefront-subcategories mt-2 flex flex-wrap gap-2"
        >
          <!-- 该根下的"全部"：点它就是选中根本身（后端会自动带上启用中的子分类） -->
          <md-filter-chip
            data-testid="market-subcategory-all"
            :label="t('pages.market.filters.allChildren')"
            :selected="categoryId === selectedRootId || undefined"
            @click="applyQuery({ category: selectedRootId })"
          />
          <md-filter-chip
            v-for="category in subcategories"
            :key="category.id"
            :data-testid="`market-subcategory-${category.slug}`"
            :label="category.displayName"
            :selected="categoryId === category.id || undefined"
            @click="applyQuery({ category: category.id })"
          />
        </div>

        <!-- 工具栏：左侧结果数，右侧排序。排序跨分类保持 -->
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-baseline gap-3">
            <h2 class="text-base font-semibold">{{ t('pages.market.home.browse') }}</h2>
            <span
              v-if="storefront.loaded.value"
              data-testid="market-result-count"
              class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ t('pages.market.resultCount', { count: storefront.totalElements.value }) }}
            </span>
          </div>
          <div
            ref="sortRef"
            class="storefront-sort"
            :class="{ 'has-indicator': sortIndicator !== null }"
            role="group"
            :aria-label="t('pages.market.home.sort')"
          >
            <span
              v-if="sortIndicator"
              data-testid="market-sort-indicator"
              aria-hidden="true"
              class="storefront-sort__indicator"
              :class="{ 'storefront-sort__indicator--animated': sortIndicatorAnimated }"
              :style="pillIndicatorStyle(sortIndicator)"
            />
            <button
              type="button"
              data-testid="market-sort-latest"
              :aria-pressed="sort === 'latest'"
              @click="applyQuery({ sort: null })"
            >{{ t('pages.market.sort.latest') }}<md-ripple /></button>
            <button
              type="button"
              data-testid="market-sort-price"
              :aria-pressed="sort !== 'latest'"
              @click="togglePriceSort"
            >{{ priceSortLabel }}<md-ripple /></button>
          </div>
        </div>

        <section class="mt-3">
          <!--
            判据是「还没拿到数据」而不是「正在加载」：SSR 阶段 pending 就是 false，
            用 pending 判会让首屏直接渲染成一个空网格。
          -->
          <div
            v-if="!storefront.loaded.value && !storefront.items.value.length && !storefront.error.value"
            data-testid="market-skeleton"
            class="product-grid"
          >
            <ProductCardSkeleton v-for="index in 10" :key="index" />
          </div>

          <EmptyState
            v-else-if="storefront.isEmpty.value"
            :key="shelfMotionKey"
            plain
            :message="keyword ? t('pages.market.search.empty', { keyword }) : t('pages.market.empty')"
          />

          <template v-else-if="storefront.items.value.length">
            <!--
              两列起步而不是单列：手机上商品卡是正方形封面 + 两行文字，单列一屏只放得下一件半，
              货架感全无。列数比内容页多一档也是同理——买东西是扫视，不是逐条阅读。
            -->
            <div
              :key="shelfMotionKey"
              data-testid="market-grid"
              class="product-grid"
              :class="{ 'product-grid--animated': shelfTransitioned }"
            >
              <ProductCard v-for="product in storefront.items.value" :key="product.id" :data="product" />
              <!-- 追加页的骨架与真实卡片同在一个网格里，续得上，不会出现整片空缝 -->
              <ProductCardSkeleton
                v-for="index in (storefront.loadingMore.value ? 5 : 0)"
                :key="`loading-${index}`"
              />
            </div>

            <LoadErrorState v-if="storefront.loadMoreError.value && !showPartialError" data-testid="market-load-more-error" compact :message="t('common.loadFailed')" :pending="storefront.loadingMore.value" @retry="requestMore()" />
            <InfiniteScrollSentinel
              v-else-if="!storefront.error.value && !storefront.loadMoreError.value"
              data-testid="market-feed-sentinel"
              silent-loading
              :has-more="storefront.hasMore.value"
              :loading-more="storefront.loadingMore.value || storefront.pending.value"
              :auto-load="!storefront.autoLoadExhausted.value"
              @load-more="requestMore()"
              @continue="requestMore(true)"
            />
          </template>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.storefront-catalog { container: product-catalog / inline-size; }
.storefront-catalog__content { display: flex; flex-direction: column; gap: 1rem; }
.storefront-categories { position: relative; isolation: isolate; display: flex; align-items: center; flex-wrap: wrap; gap: .375rem; padding-bottom: 1rem; border-bottom: 1px solid var(--md-sys-color-outline-variant); }
.storefront-categories__indicator,
.storefront-sort__indicator { position: absolute; top: 0; left: 0; z-index: 0; pointer-events: none; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); will-change: transform, width, height; }
.storefront-categories__indicator--animated,
.storefront-sort__indicator--animated { transition: transform var(--ui-duration-enter) var(--md-motion-emphasized), width var(--ui-duration-enter) var(--md-motion-emphasized), height var(--ui-duration-standard) var(--md-motion-emphasized); }
.storefront-category { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 2.5rem; overflow: hidden; padding: .5rem 1rem; border-radius: var(--md-sys-shape-full); color: var(--md-sys-color-on-surface-variant); font-size: .875rem; white-space: nowrap; cursor: pointer; transition: color var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.storefront-category:not(.storefront-category--selected):hover { background: var(--md-sys-color-surface-container); color: var(--md-sys-color-primary); }
.storefront-categories:not(.has-indicator) .storefront-category--selected { background: var(--md-sys-color-secondary-container); }
.storefront-category--selected { color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.storefront-category:focus-visible, .storefront-sort button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.storefront-subcategories { animation: storefront-subcategories-enter var(--ui-duration-standard) var(--md-motion-emphasized-decelerate); }
.storefront-sort { position: relative; isolation: isolate; display: flex; gap: .25rem; padding: .25rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container-low); font-size: .75rem; }
.storefront-sort button { position: relative; z-index: 1; overflow: hidden; padding: .375rem .875rem; border-radius: var(--md-sys-shape-full); color: var(--md-sys-color-on-surface-variant); cursor: pointer; transition: color var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.storefront-sort button[aria-pressed='false']:hover { color: var(--md-sys-color-on-surface); }
.storefront-sort:not(.has-indicator) button[aria-pressed='true'] { background: var(--md-sys-color-secondary-container); }
.storefront-sort button[aria-pressed='true'] { color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.product-grid--animated { animation: storefront-shelf-enter var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
@keyframes storefront-subcategories-enter {
  from { opacity: 0; transform: translate3d(0, -.25rem, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes storefront-shelf-enter {
  from { opacity: 0; transform: translate3d(0, .5rem, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@container product-catalog (max-width: 40rem) { .storefront-categories { flex-wrap: nowrap; overflow-x: auto; padding: .25rem .125rem .75rem; } .storefront-category { flex: none; } }
@media (prefers-reduced-motion: reduce) {
  .storefront-categories__indicator--animated,
  .storefront-sort__indicator--animated,
  .storefront-category,
  .storefront-sort button { transition: none; }
  .storefront-subcategories,
  .product-grid--animated { animation: none; }
}
</style>
