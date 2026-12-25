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
import { useViewportPinnedBar } from '../../composables/ui/useViewportPinnedBar'
import { childCategories, rootCategories, type StorefrontSort } from '../../features/commerce/model/storefront'
import { storefrontCategoryIcon } from '../../features/commerce/presentation/storefrontCategory'
import { scrollMainToWithCalibration } from '../../utils/scrollCalibration'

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

const stickySentinel = ref<HTMLElement | null>(null)
const filterAnchor = ref<HTMLElement | null>(null)
const filterBarRef = ref<HTMLElement | null>(null)
const filterBarSpacerRef = ref<HTMLElement | null>(null)
const filterBarStuck = ref(false)
const {
  isPinned: filterBarPinned,
  pinnedStyle: filterBarPinnedStyle,
  spacerStyle: filterBarSpacerStyle
} = useViewportPinnedBar(filterBarRef, filterBarSpacerRef, {
  fullBleed: true,
  pinAtRest: false
})

let stickyContainer: HTMLElement | null = null

function syncFilterBarStuck() {
  const sentinel = stickySentinel.value
  const container = stickyContainer
  if (!sentinel || !container) return
  filterBarStuck.value = sentinel.getBoundingClientRect().bottom <= container.getBoundingClientRect().top + 0.5
}

async function scrollToShelfTop() {
  await nextTick()
  const anchor = filterAnchor.value
  const main = stickyContainer ?? anchor?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
  if (!anchor || !main) return
  const targetTop = main.scrollTop + anchor.getBoundingClientRect().top - main.getBoundingClientRect().top - main.clientTop
  scrollMainToWithCalibration(main, Math.max(0, Math.ceil(targetTop)))
}

/** 局部合并路由查询参数，切换单个筛选维度时保留当前排序与关键词状态；吸顶态下同步回滚至货架起点。 */
function applyQuery(patch: Record<string, string | null>) {
  const next = { ...route.query }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key]
    else next[key] = value
  }
  const shouldScrollToShelf = filterBarStuck.value
  void router.replace({ query: next })
  if (shouldScrollToShelf) {
    void scrollToShelfTop()
  }
}

const rootCategoryList = computed(() => rootCategories(storefront.categories.value))

/**
 * 解析当前子分类栏归属的根分类 ID：选中根分类时返回其自身，选中子分类时返回其父级根分类，
 * 以便用户在子分类视图下仍可切换同级分类或返回该根分类全集。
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
const categoriesFadeLeft = ref(false)
const categoriesFadeRight = ref(false)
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

function syncCategoryScrollFade() {
  const container = categoriesRef.value
  if (!container || container.scrollWidth <= container.clientWidth + 2) {
    categoriesFadeLeft.value = false
    categoriesFadeRight.value = false
    return
  }
  categoriesFadeLeft.value = container.scrollLeft > 2
  categoriesFadeRight.value = container.scrollLeft + container.clientWidth < container.scrollWidth - 2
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
  syncCategoryScrollFade()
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
  if (stickyContainer) resizeObserver.observe(stickyContainer)
}

onMounted(() => {
  stickyContainer = stickySentinel.value?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
  stickyContainer?.addEventListener('scroll', syncFilterBarStuck, { passive: true })
  syncFilterBarStuck()
  syncCategoryIndicator(false)
  syncSortIndicator(false)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      syncFilterBarStuck()
      syncCategoryIndicator(false)
      syncSortIndicator(false)
    })
    observeIndicatorContainers()
  }
})
onBeforeUnmount(() => {
  stickyContainer?.removeEventListener('scroll', syncFilterBarStuck)
  stickyContainer = null
  resizeObserver?.disconnect()
})

watch([categoriesRef, sortRef, stickySentinel], () => {
  if (!stickyContainer && stickySentinel.value) {
    stickyContainer = stickySentinel.value.closest<HTMLElement>('[data-testid="app-content"]')
    stickyContainer?.addEventListener('scroll', syncFilterBarStuck, { passive: true })
  }
  observeIndicatorContainers()
  syncFilterBarStuck()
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
  <div data-testid="storefront-catalog" class="storefront-catalog min-w-0">
    <div v-if="pageLoad.showPageError.value" class="grid min-h-[60dvh] place-items-center">
      <LoadErrorState data-testid="market-load-error" :message="t('common.loadFailed')" :pending="pageLoad.pending.value" @retry="pageLoad.retry()" />
    </div>
    <div v-else class="storefront-catalog__content">
      <div
        v-if="discovery && (discoveryHasContent || (!discovery.error.value && discovery.data.value === null))"
        class="storefront-discovery-host"
      >
        <StorefrontDiscovery :data="discovery.data.value" />
      </div>
      <LoadErrorState v-if="showPartialError" data-testid="market-partial-error" compact :message="t('common.loadFailed')" :pending="pageLoad.pending.value" @retry="pageLoad.retry(true)" />

      <div class="min-w-0">
        <!-- 货架导语区：对齐全站发现流分区标题规范，将「逛逛好物 · 共 N 件」与店铺内搜索收纳于吸顶栏上方，保持吸顶栏单行高密度纯净度 -->
        <div data-testid="market-shelf-header" class="mb-1.5 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <h2 class="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">{{ t('pages.market.home.browse') }}</h2>
            <span
              v-if="storefront.loaded.value"
              data-testid="market-result-count"
              class="storefront-shelf-count"
            >{{ t('pages.market.resultCount', { count: storefront.totalElements.value }) }}</span>
          </div>

          <form
            v-if="merchantId"
            class="flex w-full max-w-md gap-2 sm:w-auto sm:min-w-[18rem]"
            role="search"
            :aria-label="t('pages.market.shop.search')"
            @submit.prevent="applyQuery({ keyword: search.trim() || null })"
          >
            <input
              v-model="search"
              type="search"
              maxlength="60"
              :placeholder="t('pages.market.shop.search')"
              :aria-label="t('pages.market.shop.search')"
              data-testid="shop-search"
              class="min-w-0 flex-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2 text-sm text-[var(--md-sys-color-on-surface)]"
            >
            <md-filled-tonal-button type="submit">{{ t('pages.market.shop.searchButton') }}</md-filled-tonal-button>
          </form>
        </div>

        <!-- 关键词筛选状态横幅：指示当前处于搜索过滤视图，并提供清除关键词返回全量商品列表的操作入口 -->
        <div
          v-if="keyword"
          data-testid="market-keyword-banner"
          class="mb-2 flex flex-wrap items-center gap-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2 text-sm"
        >
          <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <span class="min-w-0 text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.market.search.resultsFor', { keyword }) }}
          </span>
          <button
            type="button"
            data-testid="market-keyword-clear"
            class="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--md-sys-color-primary)] transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
            @click="applyQuery({ keyword: null })"
          >
            <UIcon name="i-lucide-x" class="size-3.5" />
            {{ t('pages.market.search.clear') }}
          </button>
        </div>

        <div ref="stickySentinel" aria-hidden="true" class="pointer-events-none h-px w-full" />
        <span ref="filterAnchor" aria-hidden="true" class="pointer-events-none block h-0 w-full" />
        <div
          v-show="filterBarPinned"
          ref="filterBarSpacerRef"
          data-viewport-pinned-spacer="true"
          aria-hidden="true"
          class="pointer-events-none w-full"
          :style="filterBarSpacerStyle"
        />

        <!-- 同排吸顶筛选栏：左侧单行横向滚动根分类，右侧最新/价格分段胶囊；若当前根分类含子分类则在吸顶栏内联动展开二级芯片 -->
        <div
          ref="filterBarRef"
          data-testid="market-filter-bar"
          :data-stuck="String(filterBarStuck)"
          :data-viewport-pinned="filterBarPinned ? 'true' : undefined"
          :data-viewport-pinned-bleed="filterBarPinned ? 'true' : undefined"
          :style="filterBarPinnedStyle"
          class="storefront-filter-bar sticky -top-4 z-30 mb-3 w-full bg-[var(--md-sys-color-surface)] py-2 sm:-top-5"
        >
          <div class="storefront-filter-bar__inner mx-auto w-full max-w-[96rem]">
            <div class="storefront-filter-bar__row">
              <div
                v-if="rootCategoryList.length"
                ref="categoriesRef"
                data-testid="market-categories"
                class="storefront-categories"
                :class="{
                  'has-indicator': categoryIndicator !== null,
                  'storefront-categories--fade-left': categoriesFadeLeft && !categoriesFadeRight,
                  'storefront-categories--fade-right': !categoriesFadeLeft && categoriesFadeRight,
                  'storefront-categories--fade-both': categoriesFadeLeft && categoriesFadeRight
                }"
                :aria-label="t('pages.market.home.categories')"
                @scroll.passive="syncCategoryScrollFade"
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
                ><UIcon name="i-lucide-layout-grid" class="storefront-category__icon size-4 shrink-0" aria-hidden="true" />{{ t('pages.market.filters.all') }}<md-ripple /></button>
                <button
                  v-for="category in rootCategoryList"
                  :key="category.id"
                  type="button"
                  :data-testid="`market-category-${category.slug}`"
                  class="storefront-category"
                  :class="{ 'storefront-category--selected': selectedRootId === category.id }"
                  :aria-pressed="selectedRootId === category.id"
                  @click="applyQuery({ category: category.id })"
                ><UIcon :name="storefrontCategoryIcon(category.slug)" class="storefront-category__icon size-4 shrink-0" aria-hidden="true" />{{ category.displayName }}<md-ripple /></button>
              </div>

              <div
                ref="sortRef"
                class="storefront-sort ml-auto shrink-0"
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

            <div
              v-if="subcategories.length"
              :key="selectedRootId ?? 'root'"
              data-testid="market-subcategories"
              class="storefront-subcategories mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:gap-2"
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
          </div>
        </div>

        <section class="storefront-shelf mt-1">
          <!-- 以 loaded 与列表非空作为首屏判据，避免 SSR 初始阶段 pending 为 false 时闪现空白网格 -->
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
            <!-- 商品网格在窄屏默认采用双列起步排布，并内联衔接追加分页骨架卡片以保持网格连续性 -->
            <div
              :key="shelfMotionKey"
              data-testid="market-grid"
              class="product-grid"
              :class="{ 'product-grid--animated': shelfTransitioned }"
            >
              <ProductCard v-for="product in storefront.items.value" :key="product.id" :data="product" />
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
.storefront-discovery-host { container: storefront / inline-size; min-width: 0; }
.storefront-shelf { container: product-catalog / inline-size; min-width: 0; }
.storefront-catalog__content { display: flex; min-width: 0; flex-direction: column; gap: 1.25rem; }
.storefront-shelf-count {
  display: inline-flex;
  align-items: center;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.1875rem 0.625rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  line-height: 1.125rem;
  font-weight: 500;
}
.storefront-filter-bar__row { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 0.5rem; }
@media (min-width: 640px) { .storefront-filter-bar__row { gap: 0.75rem; } }
.storefront-categories {
  position: relative;
  isolation: isolate;
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  flex-wrap: nowrap;
  gap: 0.25rem;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding-block: 0.125rem;
  scrollbar-width: none;
}
.storefront-categories::-webkit-scrollbar,
.storefront-subcategories::-webkit-scrollbar { display: none; }
.storefront-categories--fade-right {
  -webkit-mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 1.25rem), transparent 100%);
  mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 1.25rem), transparent 100%);
}
.storefront-categories--fade-left {
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 1.25rem, #000 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 1.25rem, #000 100%);
}
.storefront-categories--fade-both {
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 1.25rem, #000 calc(100% - 1.25rem), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 1.25rem, #000 calc(100% - 1.25rem), transparent 100%);
}
.storefront-categories__indicator,
.storefront-sort__indicator { position: absolute; top: 0; left: 0; z-index: 0; pointer-events: none; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); will-change: transform, width, height; }
.storefront-categories__indicator--animated,
.storefront-sort__indicator--animated { transition: transform var(--ui-duration-enter) var(--md-motion-emphasized), width var(--ui-duration-enter) var(--md-motion-emphasized), height var(--ui-duration-standard) var(--md-motion-emphasized); }
.storefront-category {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 0.4375rem;
  min-height: 2.25rem;
  overflow: hidden;
  padding: 0.375rem 0.875rem;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.875rem;
  line-height: 1.25rem;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.storefront-category:not(.storefront-category--selected):hover { background: var(--md-sys-color-surface-container); color: var(--md-sys-color-primary); }
.storefront-categories:not(.has-indicator) .storefront-category--selected { background: var(--md-sys-color-secondary-container); }
.storefront-category--selected { color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.storefront-category:focus-visible, .storefront-sort button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.storefront-subcategories { animation: storefront-subcategories-enter var(--ui-duration-standard) var(--md-motion-emphasized-decelerate); }
.storefront-sort {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  min-height: 2.25rem;
  gap: 0.1875rem;
  padding: 0.1875rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-low);
  font-size: 0.8125rem;
  line-height: 1.25rem;
}
.storefront-sort button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 1.875rem;
  overflow: hidden;
  padding: 0.25rem 0.875rem;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.storefront-sort button[aria-pressed='false']:hover { color: var(--md-sys-color-on-surface); }
.storefront-sort:not(.has-indicator) button[aria-pressed='true'] { background: var(--md-sys-color-secondary-container); }
.storefront-sort button[aria-pressed='true'] { color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.product-grid--animated { animation: storefront-shelf-enter var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
@media (max-width: 479px) {
  .storefront-category {
    min-height: 2rem;
    padding: 0.25rem 0.6875rem;
    font-size: 0.8125rem;
  }
  .storefront-category__icon { display: none; }
  .storefront-sort {
    min-height: 2rem;
    font-size: 0.75rem;
  }
  .storefront-sort button {
    min-height: 1.625rem;
    padding: 0.1875rem 0.6875rem;
  }
}
@keyframes storefront-subcategories-enter {
  from { opacity: 0; transform: translate3d(0, -.25rem, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes storefront-shelf-enter {
  from { opacity: 0; transform: translate3d(0, .5rem, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .storefront-categories__indicator--animated,
  .storefront-sort__indicator--animated,
  .storefront-category,
  .storefront-sort button { transition: none; }
  .storefront-subcategories,
  .product-grid--animated { animation: none; }
}
</style>
