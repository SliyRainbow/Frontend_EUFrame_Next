import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import ForumHighlightCarousel from '../../../app/components/forum/ForumHighlightCarousel.vue'
import type { ForumHighlight } from '../../../app/features/forum/model/highlight'

function highlight(overrides: Partial<ForumHighlight> = {}): ForumHighlight {
  return {
    topicId: '101',
    title: '精选讨论帖',
    coverImage: 'https://cdn.example.com/highlight.png',
    boardName: '综合讨论',
    recommendation: '社区编辑推荐',
    ...overrides
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('ForumHighlightCarousel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(400)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders valid cover images and rejects unsafe cover URLs with tonal placeholder', async () => {
    const wrapper = mount(ForumHighlightCarousel, {
      props: {
        items: [
          highlight({ topicId: '101', coverImage: 'https://cdn.example.com/valid.png' }),
          highlight({ topicId: '102', coverImage: 'javascript:alert(1)' })
        ]
      },
      global
    })
    await flushPromises()

    const cards = wrapper.findAll('[data-testid="forum-highlight-card"]')
    expect(cards).toHaveLength(2)

    expect(cards[0]!.classes()).not.toContain('forum-highlights__card--tonal')
    expect(cards[0]!.find('img').attributes('src')).toBe('https://cdn.example.com/valid.png')
    expect(cards[0]!.find('.forum-highlights__scrim').exists()).toBe(true)

    expect(cards[1]!.classes()).toContain('forum-highlights__card--tonal')
    expect(cards[1]!.find('img').exists()).toBe(false)
    expect(cards[1]!.find('.forum-highlights__placeholder').exists()).toBe(true)
    expect(cards[1]!.find('.forum-highlights__scrim').exists()).toBe(false)
  })

  it('falls back to tonal placeholder on image error and resets when items change', async () => {
    const brokenUrl = 'https://cdn.example.com/broken.png'
    const wrapper = mount(ForumHighlightCarousel, {
      props: {
        items: [highlight({ topicId: '201', coverImage: brokenUrl })]
      },
      global
    })
    await flushPromises()

    const card = wrapper.get('[data-testid="forum-highlight-card"]')
    expect(card.find('img').attributes('src')).toBe(brokenUrl)

    await card.find('img').trigger('error')
    expect(card.classes()).toContain('forum-highlights__card--tonal')
    expect(card.find('img').exists()).toBe(false)
    expect(card.find('.forum-highlights__scrim').exists()).toBe(false)

    await wrapper.setProps({
      items: [highlight({ topicId: '202', coverImage: brokenUrl })]
    })
    await flushPromises()
    const updatedCard = wrapper.get('[data-testid="forum-highlight-card"]')
    expect(updatedCard.classes()).not.toContain('forum-highlights__card--tonal')
    expect(updatedCard.find('img').attributes('src')).toBe(brokenUrl)
  })
})
