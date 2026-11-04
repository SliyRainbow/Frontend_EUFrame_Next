<script setup lang="ts">
/**
 * 周边商城店面：买家（含游客）浏览在售商品。
 *
 * 页面结构对齐淘宝/京东式的货架页：分类导航（根分类一排，选中后其子分类
 * 在下方出现第二排）+ 工具栏（结果数、最新/价格排序）+ 卡片网格 + 无限滚动哨兵。
 * 首屏与加载更多都用与卡片同形的骨架，避免加载完成时的高度跳变。
 *
 * **筛选条件全部落在 URL 上**（`?category=&sort=&keyword=`），不藏在组件状态里：
 * 首屏因此能在服务端直出同一份列表，搜索结果也才是可分享、可收藏、可后退的。
 * 换条件走 `router.replace` 而不是 `push`——逛货架时调了三次筛选，
 * 后退键应当回到进商城之前，而不是倒着退三次筛选。
 *
 * **页面没有自己的搜索框**：搜索入口统一在顶栏。买家在商城里用顶栏搜索时，
 * 联想词来自在售商品、回车落到 `/market?keyword=`（见 `TopbarSearch.vue`）。
 * 一个站两个搜索框，用户得先猜哪个搜的是什么。
 *
 * 这里不做任何可见性判断：接口只返回在售商品（由后端 StorefrontService 保证）。
 * 在展示层再筛一遍意味着每多一个入口就多一次忘记筛的机会。
 */
import { computed } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ProductCard from '../../components/commerce/ProductCard.vue'
import ProductCardSkeleton from '../../components/commerce/ProductCardSkeleton.vue'
import { useStorefront } from '../../composables/commerce/useStorefront'
import { useSeo } from '../../composables/ui/useSeo'
import { childCategories, rootCategories, type StorefrontSort } from '../../features/commerce/model/storefront'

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

const storefront = useStorefront(categoryId, sort, keyword)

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

useSeo({
  title: () => (keyword.value
    ? t('seo.market.searchTitle', { keyword: keyword.value })
    : t('seo.market.title')),
  description: () => t('seo.market.description')
})
</script>

<template>
  <div data-testid="market-page">
    <PageHeader
      icon="i-lucide-shopping-bag"
      :title="t('pages.market.title')"
      :description="t('pages.market.description')"
    />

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
      data-testid="market-categories"
      class="mt-4 flex flex-wrap gap-2"
    >
      <md-filter-chip
        data-testid="market-category-all"
        :label="t('pages.market.filters.all')"
        :selected="categoryId === null || undefined"
        @click="applyQuery({ category: null })"
      />
      <md-filter-chip
        v-for="category in rootCategories(storefront.categories.value)"
        :key="category.id"
        :data-testid="`market-category-${category.slug}`"
        :label="category.displayName"
        :selected="selectedRootId === category.id || undefined"
        @click="applyQuery({ category: category.id })"
      />
    </div>

    <div
      v-if="subcategories.length"
      data-testid="market-subcategories"
      class="mt-2 flex flex-wrap gap-2"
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
      <div>
        <span
          v-if="storefront.loaded.value"
          data-testid="market-result-count"
          class="text-sm text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('pages.market.resultCount', { count: storefront.totalElements.value }) }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <md-filter-chip
          data-testid="market-sort-latest"
          :label="t('pages.market.sort.latest')"
          :selected="sort === 'latest' || undefined"
          @click="applyQuery({ sort: null })"
        />
        <md-filter-chip
          data-testid="market-sort-price"
          :label="priceSortLabel"
          :selected="sort !== 'latest' || undefined"
          @click="togglePriceSort"
        />
      </div>
    </div>

    <section class="mt-5">
      <!--
        判据是「还没拿到数据」而不是「正在加载」：SSR 阶段 pending 就是 false，
        用 pending 判会让首屏直接渲染成一个空网格。
      -->
      <div
        v-if="!storefront.loaded.value && !storefront.items.value.length"
        data-testid="market-skeleton"
        class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        <ProductCardSkeleton v-for="index in 10" :key="index" />
      </div>

      <EmptyState
        v-else-if="storefront.isEmpty.value"
        :message="keyword ? t('pages.market.search.empty', { keyword }) : t('pages.market.empty')"
      />

      <template v-else>
        <!--
          两列起步而不是单列：手机上商品卡是正方形封面 + 两行文字，单列一屏只放得下一件半，
          货架感全无。列数比内容页多一档也是同理——买东西是扫视，不是逐条阅读。
        -->
        <div
          data-testid="market-grid"
          class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
        >
          <ProductCard v-for="product in storefront.items.value" :key="product.id" :data="product" />
          <!-- 追加页的骨架与真实卡片同在一个网格里，续得上，不会出现整片空缝 -->
          <ProductCardSkeleton
            v-for="index in (storefront.loadingMore.value ? 5 : 0)"
            :key="`loading-${index}`"
          />
        </div>

        <InfiniteScrollSentinel
          data-testid="market-feed-sentinel"
          silent-loading
          :has-more="storefront.hasMore.value"
          :loading-more="storefront.loadingMore.value"
          :auto-load="!storefront.autoLoadExhausted.value"
          @load-more="storefront.loadMore"
          @continue="storefront.continueAutoLoad"
        />
      </template>
    </section>
  </div>
</template>
