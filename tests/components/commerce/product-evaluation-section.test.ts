/**
 * 商品页评价区。
 *
 * 钉住：chip 上的条数来自汇总（前端不自己数星星）、条数为 0 的档照样可点、
 * 空状态区分"根本没人评"和"这个筛选下没有"、换筛选取数时画骨架而不是一片空白、
 * 有下一页才出现"查看更多"。
 */
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ProductEvaluationSection from '../../../app/components/commerce/ProductEvaluationSection.vue'
import type { ProductEvaluationsState } from '../../../app/composables/commerce/useProductEvaluations'
import type {
  EvaluationFilter,
  EvaluationSummary,
  PublicEvaluation
} from '../../../app/features/commerce/model/evaluation'

function evaluation(id: string): PublicEvaluation {
  return {
    id,
    productId: '113',
    productTitle: null,
    score: 5,
    sentiment: 'POSITIVE',
    content: `很喜欢 ${id}`,
    imageUrls: [],
    anonymous: false,
    systemDefault: false,
    author: { userId: '7', displayName: '夜流', avatar: null },
    skuName: null,
    createdAt: '2026-09-20T08:00:00Z',
    reply: null
  }
}

const SUMMARY: EvaluationSummary = {
  total: 3, averageScore: 3.7, positive: 2, neutral: 0, negative: 1, withImages: 1, systemDefaults: 0,
  countByScore: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 2 }
}

/** 与 useProductEvaluations 同形的状态桩：组件只读 ref、调方法。 */
function state(overrides: { summary?: EvaluationSummary | null, items?: PublicEvaluation[], filter?: EvaluationFilter, loaded?: boolean, loading?: boolean, hasMore?: boolean } = {}) {
  const hasMore = ref(overrides.hasMore ?? false)
  return {
    summary: ref(overrides.summary === undefined ? SUMMARY : overrides.summary),
    items: ref(overrides.items ?? [evaluation('1'), evaluation('2')]),
    filter: ref<EvaluationFilter>(overrides.filter ?? 'all'),
    loading: ref(overrides.loading ?? false),
    loadingMore: ref(false),
    loaded: ref(overrides.loaded ?? true),
    failed: ref(false),
    hasMore: computed(() => hasMore.value),
    load: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadMore: vi.fn(async () => undefined),
    switchFilter: vi.fn(async () => undefined)
  } as unknown as ProductEvaluationsState
}

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

describe('ProductEvaluationSection', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('shows the average, the positive rate and chips counted by the server', () => {
    const wrapper = mount(ProductEvaluationSection, { props: { evaluations: state() }, global })

    expect(wrapper.get('[data-testid="product-evaluations-score"]').text()).toContain('3.7')
    expect(wrapper.get('[data-testid="product-evaluations-rate"]').text()).toBe('好评率 67%')
    expect(wrapper.get('[data-testid="product-evaluations-filter-all"]').attributes('label')).toBe('全部 3')
    expect(wrapper.get('[data-testid="product-evaluations-filter-negative"]').attributes('label')).toBe('差评 1')
    // 0 条的档照样显示："中评 0"本身就是信息
    expect(wrapper.get('[data-testid="product-evaluations-filter-neutral"]').attributes('label')).toBe('中评 0')
    expect(wrapper.findAll('article')).toHaveLength(2)
  })

  it('says how many of the reviews are system defaults, and nothing when there are none', () => {
    const plain = mount(ProductEvaluationSection, { props: { evaluations: state() }, global })
    expect(plain.find('[data-testid="product-evaluations-defaults"]').exists()).toBe(false)

    const withDefaults = mount(ProductEvaluationSection, {
      props: { evaluations: state({ summary: { ...SUMMARY, total: 29, positive: 28, countByScore: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 28 }, systemDefaults: 26 } }) },
      global
    })
    expect(withDefaults.get('[data-testid="product-evaluations-defaults"]').text()).toBe('含 26 条系统默认好评')
  })

  it('switches the filter through the shared state', async () => {
    const evaluations = state()
    const wrapper = mount(ProductEvaluationSection, { props: { evaluations }, global })

    await wrapper.get('[data-testid="product-evaluations-filter-with_images"]').trigger('click')

    expect(evaluations.switchFilter).toHaveBeenCalledWith('with_images')
  })

  it('tells "nobody reviewed yet" apart from "nothing under this filter"', () => {
    const empty = mount(ProductEvaluationSection, {
      props: { evaluations: state({ items: [], summary: { ...SUMMARY, total: 0, averageScore: null, positive: 0, negative: 0, withImages: 0 } }) },
      global
    })
    expect(empty.get('[data-testid="product-evaluations-empty"]').text()).toBe('还没有人评价这件商品')
    // 没有评价就没有平均分可言，不画 0 分
    expect(empty.find('[data-testid="product-evaluations-score"]').exists()).toBe(false)
    expect(empty.find('[data-testid="product-evaluations-filters"]').exists()).toBe(false)

    const filtered = mount(ProductEvaluationSection, {
      props: { evaluations: state({ items: [], filter: 'neutral' }) },
      global
    })
    expect(filtered.get('[data-testid="product-evaluations-empty"]').text()).toBe('这个筛选下还没有评价')
  })

  it('shows the skeleton on first paint and while a new filter is loading', () => {
    const first = mount(ProductEvaluationSection, { props: { evaluations: state({ loaded: false }) }, global })
    expect(first.find('[data-testid="product-evaluations-skeleton"]').exists()).toBe(true)

    const switching = mount(ProductEvaluationSection, {
      props: { evaluations: state({ items: [], loading: true, filter: 'negative' }) },
      global
    })
    expect(switching.find('[data-testid="product-evaluations-skeleton"]').exists()).toBe(true)
    expect(switching.find('[data-testid="product-evaluations-empty"]').exists()).toBe(false)
  })

  it('offers "show more" only when there is a next page', async () => {
    const without = mount(ProductEvaluationSection, { props: { evaluations: state() }, global })
    expect(without.find('[data-testid="product-evaluations-more"]').exists()).toBe(false)

    const evaluations = state({ hasMore: true })
    const withMore = mount(ProductEvaluationSection, { props: { evaluations }, global })
    await withMore.get('[data-testid="product-evaluations-more"]').trigger('click')
    expect(evaluations.loadMore).toHaveBeenCalled()
  })

  it('displays buyer avatar and nickname on system-default positive evaluations while keeping anonymous ones masked', () => {
    const defaultItem: PublicEvaluation = {
      ...evaluation('901'),
      content: null,
      systemDefault: true,
      anonymous: false,
      author: { userId: '531', displayName: '悠然_时光', avatar: '/api/v1/media/9473/content' }
    }
    const anonymousItem: PublicEvaluation = {
      ...evaluation('902'),
      anonymous: true,
      author: null
    }
    const wrapper = mount(ProductEvaluationSection, {
      props: { evaluations: state({ items: [defaultItem, anonymousItem] }) },
      global
    })

    const defaultCard = wrapper.get('[data-testid="evaluation-901"]')
    expect(defaultCard.get('[data-testid="evaluation-author"]').text()).toBe('悠然_时光')
    expect(defaultCard.get('img').attributes('src')).toBe('/api/v1/media/9473/content')
    expect(defaultCard.get('[data-testid="evaluation-default-badge"]').text()).toBe('系统默认好评')
    expect(defaultCard.get('[data-testid="evaluation-no-text"]').text()).toContain('系统默认给出好评')

    const anonymousCard = wrapper.get('[data-testid="evaluation-902"]')
    expect(anonymousCard.get('[data-testid="evaluation-author"]').text()).toBe('匿名买家')
    expect(anonymousCard.find('img').exists()).toBe(false)
    expect(anonymousCard.find('[data-testid="evaluation-default-badge"]').exists()).toBe(false)
  })
})
