import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import VisualCard from '../../../app/components/content/cards/VisualCard.vue'
import type { VisualCardData } from '../../../app/mocks/sample-content'

const sample: VisualCardData = {
  id: 'v1', title: '示例标题', author: 'User_1', ago: '3 天前',
  ratio: '16:9', thumbHue: 200
}

describe('VisualCard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders title, author and ago', () => {
    const wrapper = mount(VisualCard, { props: { data: sample } })
    expect(wrapper.get('[data-testid="visual-card-title"]').text()).toContain('示例标题')
    expect(wrapper.get('[data-testid="visual-card-meta"]').text()).toContain('User_1')
    expect(wrapper.get('[data-testid="visual-card-meta"]').text()).toContain('3 天前')
  })

  it('applies aspect ratio class for 16:9', () => {
    const wrapper = mount(VisualCard, { props: { data: sample } })
    expect(wrapper.get('[data-testid="visual-card-thumb"]').classes()).toContain('aspect-video')
  })

  it('applies square class for 1:1', () => {
    const wrapper = mount(VisualCard, { props: { data: { ...sample, ratio: '1:1' } } })
    expect(wrapper.get('[data-testid="visual-card-thumb"]').classes()).toContain('aspect-square')
  })

  it('embeds thumbHue in inline gradient style', () => {
    const wrapper = mount(VisualCard, { props: { data: sample } })
    const style = wrapper.get('[data-testid="visual-card-thumb"]').attributes('style') ?? ''
    expect(style).toContain('hsl(200')
    expect(style).toContain('hsl(230')
  })
})
