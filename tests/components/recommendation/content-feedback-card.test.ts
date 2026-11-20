/**
 * 首页推荐卡片上的「不感兴趣」。
 *
 * 钉住：「这部作品」一项不用等；作者与标签在指针移上来之后才去取，取到之前是一行不可点的「加载中」；
 * 选了哪一项就把哪一个对象交出去；说过之后原位盖上对应的提示，撤销交给状态层，被盖住的卡不再能聚焦。
 * 卡片上方写着推荐理由，佐证的名字没有了就换一句不带名字的；点开卡片（含中键）报一次点击，点菜单不算。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { CONTENT_CARD_FEEDBACK } from '../../../app/composables/recommendation/content-card-feedback-context'
import ContentFeedbackCard from '../../../app/components/recommendation/ContentFeedbackCard.vue'
import type { RecommendationCardFeedback } from '../../../app/composables/recommendation/useRecommendationCardFeedback'
import type {
  NotInterestedOptions,
  NotInterestedTarget,
  RecommendationReason,
  RecommendedFeedItem
} from '../../../app/features/recommendation/model/recommendation'

const MenuStub = defineComponent({
  name: 'UMdMenu',
  props: ['items', 'disabled'],
  emits: ['select'],
  setup(props, { emit }) {
    return () => h('div', { 'data-testid': 'menu', 'data-disabled': String(Boolean(props.disabled)) },
      (props.items as Array<{ key: string, label: string, disabled?: boolean }>).map(item => h('button', {
        'data-menu-key': item.key,
        disabled: item.disabled,
        onClick: () => emit('select', item)
      }, item.label)))
  }
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UMdMenu: MenuStub,

  }
}

const ITEM: RecommendedFeedItem = {
  id: '42', authorId: '7', title: '一部推荐', coverUrl: null, summary: null, type: 'VIDEO',
  viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
  createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
}

function fakeFeedback(state: { options?: NotInterestedOptions, target?: NotInterestedTarget, busy?: boolean } = {}) {
  return {
    targetOf: vi.fn(() => state.target),
    optionsOf: vi.fn(() => state.options),
    isBusy: vi.fn(() => state.busy ?? false),
    prefetchOptions: vi.fn(),
    markNotInterested: vi.fn(async () => true),
    undo: vi.fn(async () => true),
    recordOpen: vi.fn()
  } satisfies RecommendationCardFeedback
}

function menuKeys(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('[data-menu-key]').map(item => item.attributes('data-menu-key'))
}

describe('ContentFeedbackCard', () => {
  it('uses shared feedback on ordinary content cards and hides controls for guests', async () => {
    const enabled = ref(true)
    const feedback = fakeFeedback()
    const wrapper = mount(ContentFeedbackCard, { props: { item: ITEM }, global: {
      ...global, provide: { [CONTENT_CARD_FEEDBACK as symbol]: { feedback, enabled } }
    } })
    expect(wrapper.find('[data-testid="menu"]').exists()).toBe(true)
    expect(feedback.prefetchOptions).not.toHaveBeenCalled()
    enabled.value = false
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="menu"]').exists()).toBe(false)
  })

  it('offers the work right away and fetches the rest once the pointer arrives', async () => {
    const feedback = fakeFeedback()
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback }, global })

    expect(menuKeys(wrapper)).toEqual(['article:42', 'loading'])
    expect(wrapper.get('[data-menu-key="loading"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="menu"]').element.parentElement!.dispatchEvent(new Event('pointerenter'))
    expect(feedback.prefetchOptions).toHaveBeenCalledWith('42')
  })

  it('lists the author and the matching tags once they are known and hands over the chosen one', async () => {
    const feedback = fakeFeedback({ options: { articleId: '42', author: { id: '7', name: '小明' }, tags: [{ id: '20', name: '暮光闪闪' }] } })
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback }, global })

    expect(menuKeys(wrapper)).toEqual(['article:42', 'author:7', 'tag:20'])
    expect(wrapper.get('[data-menu-key="author:7"]').text()).toBe('不想看：小明')
    expect(wrapper.get('[data-menu-key="tag:20"]').text()).toBe('不想看「暮光闪闪」')

    await wrapper.get('[data-menu-key="tag:20"]').trigger('click')
    expect(feedback.markNotInterested).toHaveBeenCalledWith('42', { kind: 'tag', id: '20', name: '暮光闪闪' })
  })

  it('never offers the viewer as an author to hide', () => {
    const feedback = fakeFeedback({ options: { articleId: '42', author: null, tags: [] } })
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback }, global })

    expect(menuKeys(wrapper)).toEqual(['article:42'])
  })

  it('covers a dismissed card in place, says what will change and hands the undo over', async () => {
    const feedback = fakeFeedback({ target: { kind: 'author', id: '7', name: '小明' } })
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback }, global })

    expect(wrapper.find('[data-testid="menu"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="recommended-card-dismissed-42"]').text()).toContain('将不再推荐 小明 的作品')
    expect(wrapper.get('[data-testid="content-feedback-body"]').attributes('inert')).toBeDefined()
    expect(wrapper.get('[data-testid="recommended-card-dismissed-42"] a').attributes('href')).toBe('/account/recommendation/not-interested')

    await wrapper.get('[data-testid="recommended-card-undo-42"]').trigger('click')
    expect(feedback.undo).toHaveBeenCalledWith('42')
  })

  it.each<[RecommendationReason, string]>([
    [{ channel: 'FOLLOWING', subject: null }, '你关注的创作者'],
    [{ channel: 'INTEREST', subject: '暮光闪闪' }, '因为你喜欢「暮光闪闪」'],
    [{ channel: 'SIMILAR', subject: '第一话' }, '看过《第一话》的人也在看'],
    [{ channel: 'TITLE', subject: '第一话' }, '因为你看过《第一话》'],
    // 佐证他现在看不到了：不提名字
    [{ channel: 'TITLE', subject: null }, '和你看过的作品相关'],
    [{ channel: 'TRENDING', subject: null }, '近期热门'],
    [{ channel: 'FRESH', subject: null }, '新发布']
  ])('says why it is recommended: %o', (reason, text) => {
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' },
      props: { item: { ...ITEM, recommendationReason: reason }, feedback: fakeFeedback() },
      global
    })

    const caption = wrapper.get('[data-testid="recommendation-reason"]')
    expect(caption.text()).toBe(text)
    expect(caption.attributes('data-reason')).toBe(reason.channel)
  })

  it('shows no reason line for a card that came without one', () => {
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback: fakeFeedback() }, global })

    expect(wrapper.find('[data-testid="recommendation-reason"]').exists()).toBe(false)
  })

  it('reports opening the card, also in a new tab, but not using its menu', async () => {
    const reason: RecommendationReason = { channel: 'SIMILAR', subject: '第一话' }
    const feedback = fakeFeedback()
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' },
      props: { item: { ...ITEM, recommendationReason: reason }, feedback },
      global
    })

    await wrapper.get('[data-menu-key="article:42"]').trigger('click')
    await wrapper.get('[data-testid="tag-link"]').trigger('click')
    await wrapper.get('[data-testid="tag-link"]').trigger('auxclick', { button: 1 })
    expect(feedback.recordOpen).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="card-link"]').trigger('click')
    await wrapper.get('[data-testid="card-link"]').trigger('auxclick', { button: 1 })
    await wrapper.get('[data-testid="card-link"]').trigger('auxclick', { button: 2 })
    expect(feedback.recordOpen).toHaveBeenCalledTimes(2)
    expect(feedback.recordOpen).toHaveBeenCalledWith('42', reason, undefined)
  })

  it('holds the menu while a request for this card is on its way', () => {
    const feedback = fakeFeedback({ busy: true })
    const wrapper = mount(ContentFeedbackCard, { slots: { default: '<article><a href="/video/42" data-testid="card-link">Video</a><a href="/search?tag=MLP" data-testid="tag-link">MLP</a></article>' }, props: { item: ITEM, feedback }, global })

    expect(wrapper.get('[data-testid="menu"]').attributes('data-disabled')).toBe('true')
  })
})
