import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ReadingCard from '../../../app/components/content/cards/ReadingCard.vue'
import type { ReadingCardData } from '../../../app/types/content-cards'

const sample: ReadingCardData = {
  id: 'r1', title: '示例书名', summary: '示例简介内容', author: '作者一', words: '12.3万字',
  ago: '昨日更新', tags: ['玄幻', '热血']
}

describe('ReadingCard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders a vertical book-style card with portrait cover', () => {
    const wrapper = mount(ReadingCard, { props: { data: sample } })
    const card = wrapper.get('[data-testid="reading-card"]')
    expect(card.classes()).toEqual(expect.arrayContaining(['flex', 'flex-col']))
    expect(card.classes()).not.toContain('h-32')
    const cover = wrapper.get('[data-testid="reading-card-cover"]')
    expect(cover.classes()).toEqual(expect.arrayContaining(['aspect-[3/4]', 'w-full']))
    expect(cover.get('[data-testid="content-cover-placeholder"]').attributes('style') ?? '').not.toContain('gradient')
    expect(cover.find('[data-testid="reading-card-spine"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="reading-card-title"]').classes()).toContain('text-sm')
  })

  it('renders title, summary, meta and tags', () => {
    const wrapper = mount(ReadingCard, { props: { data: sample } })
    expect(wrapper.get('[data-testid="reading-card-title"]').text()).toBe('示例书名')
    expect(wrapper.get('[data-testid="reading-card-summary"]').text()).toContain('示例简介')
    expect(wrapper.get('[data-testid="reading-card-meta"]').text()).toContain('作者一')
    expect(wrapper.get('[data-testid="reading-card-meta"]').text()).toContain('12.3万字')
    const tags = wrapper.findAll('[data-testid="reading-card-tag"]')
    expect(tags).toHaveLength(2)
    expect(tags[0]!.text()).toBe('玄幻')
  })

  it('does not render layered 3D book wrapper', () => {
    const wrapper = mount(ReadingCard, { props: { data: sample } })
    expect(wrapper.find('[data-testid="reading-card-book"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="reading-card"]').attributes('style') ?? '').not.toContain('box-shadow')
  })
})
