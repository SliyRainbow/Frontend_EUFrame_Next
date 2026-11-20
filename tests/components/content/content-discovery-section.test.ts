import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import type { ContentFeedHandle } from '../../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'
import ContentDiscoverySection from '../../../app/components/content/common/ContentDiscoverySection.vue'

function feed() {
  return {
    items: ref<ContentFeedItem[]>([]), pending: ref(false), error: ref<unknown>(new Error('offline')),
    loaded: ref(true), loadInitial: vi.fn(async () => {})
  }
}
const state = { category: ref(''), discovery: feed() }
vi.mock('../../../app/composables/content/useContentDiscovery', () => ({ useContentDiscovery: () => ({ category: state.category }) }))
vi.mock('../../../app/composables/content/useContentDiscoveryFeed', () => ({ useContentDiscoveryFeed: () => state.discovery }))

function render(hero = feed()) {
  return mount(ContentDiscoverySection, {
    props: { type: 'LITERATURE', hero: hero as unknown as ContentFeedHandle },
    slots: { hero: '<div data-testid="hero-content">Featured content</div>' },
    global: { stubs: {
      UIcon: { template: '<i />' },
      ContentDiscoveryFeed: { template: '<div data-testid="discovery-content" />' }
    } }
  })
}

describe('ContentDiscoverySection', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    state.category.value = ''
    state.discovery = feed()
  })

  it('combines initial failures and retries both regions without duplicate retry requests', async () => {
    const hero = feed()
    let finishHero!: () => void
    let finishDiscovery!: () => void
    hero.loadInitial.mockImplementation(() => new Promise(resolve => {
      hero.pending.value = true
      hero.error.value = null
      finishHero = () => {
        hero.items.value = [{ id: '1', type: 'LITERATURE', title: 'Recovered work' } as ContentFeedItem]
        hero.pending.value = false
        resolve()
      }
    }))
    state.discovery.loadInitial.mockImplementation(() => new Promise(resolve => {
      state.discovery.pending.value = true
      state.discovery.error.value = null
      finishDiscovery = () => { state.discovery.pending.value = false; resolve() }
    }))
    const wrapper = render(hero)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="hero-content"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="discovery-content"]').exists()).toBe(false)

    const retry = wrapper.get('md-filled-button')
    await retry.trigger('click')
    expect(retry.attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    await retry.trigger('click')
    expect(hero.loadInitial).toHaveBeenCalledOnce()
    expect(state.discovery.loadInitial).toHaveBeenCalledOnce()
    finishHero()
    finishDiscovery()
    await flushPromises()
    expect(wrapper.find('[data-testid="content-section-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="hero-content"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="discovery-content"]').exists()).toBe(true)
  })

  it('keeps usable results visible when another region fails', () => {
    const hero = feed()
    state.discovery.items.value = [{ id: '1', type: 'LITERATURE', title: 'Existing work' } as ContentFeedItem]
    const wrapper = render(hero)
    expect(wrapper.find('[data-testid="content-section-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="discovery-content"]').exists()).toBe(true)
  })

  it('retries only the discovery list when a subcategory hides the Hero', async () => {
    state.category.value = 'novel'
    const hero = feed()
    const wrapper = render(hero)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    await wrapper.get('md-filled-button').trigger('click')
    await flushPromises()
    expect(state.discovery.loadInitial).toHaveBeenCalledOnce()
    expect(hero.loadInitial).not.toHaveBeenCalled()
  })
})
