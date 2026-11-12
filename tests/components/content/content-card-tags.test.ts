import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import ContentCardTags from '../../../app/components/content/common/ContentCardTags.vue'

const width = ref(256)
vi.mock('../../../app/composables/ui/useElementWidth', () => ({ useElementWidth: () => width }))

const NuxtLink = { name: 'NuxtLink', props: ['to'], template: '<a><slot /></a>' }
const global = { stubs: { NuxtLink } }

describe('ContentCardTags', () => {
  beforeEach(() => { width.value = 256 })

  it('omits the row when there are no usable tags', () => {
    const wrapper = mount(ContentCardTags, { attachTo: document.body, props: { tags: ['', '  '] }, global })
    expect(wrapper.get('[data-testid="content-card-tags"]').isVisible()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('retains saved order, removes empty duplicates and preserves exact tag links', () => {
    const wrapper = mount(ContentCardTags, { props: { tags: [' C++ & MLP ', '', 'C++ & MLP', '冒险', '同人'] }, global })
    const links = wrapper.findAllComponents(NuxtLink)
    expect(links).toHaveLength(3)
    expect(links.map(link => link.props('to'))).toEqual([
      { path: '/search', query: { tag: 'C++ & MLP' } },
      { path: '/search', query: { tag: '冒险' } },
      { path: '/search', query: { tag: '同人' } }
    ])
    expect(links.map(link => link.attributes('title'))).toEqual(['C++ & MLP', '冒险', '同人'])
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('adapts the visible count and remaining total when the card width changes', async () => {
    const wrapper = mount(ContentCardTags, { props: { tags: ['冒险', '日常', '同人', '奇幻', '友情', '日常', ''] }, global })
    for (const [nextWidth, visible] of [[140, 1], [220, 2], [300, 3], [400, 4]]) {
      width.value = nextWidth!
      await wrapper.vm.$nextTick()
      expect(wrapper.findAllComponents(NuxtLink)).toHaveLength(visible!)
      expect(wrapper.get('button').text()).toBe(`+${5 - visible!}`)
      expect(wrapper.get('button').attributes('aria-label')).toBe(`查看其余 ${5 - visible!} 个标签`)
    }
  })

  it('replaces links when a reused card receives another work', async () => {
    const wrapper = mount(ContentCardTags, { props: { tags: ['旧标签'] }, global })
    await wrapper.setProps({ tags: ['新标签'] })
    expect(wrapper.findComponent(NuxtLink).props('to')).toEqual({ path: '/search', query: { tag: '新标签' } })
    expect(wrapper.text()).not.toContain('旧标签')
    await wrapper.setProps({ tags: [] })
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('expands all tags in place and collapses without creating a floating panel', async () => {
    width.value = 140
    const values = ['冒险', '友情', '很长的标签WithoutSpaces', 'C++ & MLP']
    const wrapper = mount(ContentCardTags, { props: { tags: values }, global })
    const button = wrapper.get('button')
    const original = button.element
    await button.trigger('click')
    expect(wrapper.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('true')
    expect(wrapper.findAllComponents(NuxtLink).map(link => link.props('to'))).toEqual(values.map(tag => ({ path: '/search', query: { tag } })))
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[popover]').exists()).toBe(false)
    expect(button.attributes('popovertarget')).toBeUndefined()
    expect(wrapper.emitted('open-change')).toEqual([[true]])
    await button.trigger('click')
    expect(wrapper.findAllComponents(NuxtLink)).toHaveLength(1)
    expect(button.element).toBe(original)
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.emitted('open-change')).toEqual([[true], [false]])
  })

  it('keeps expanded tags visible across resizes and resets them when the content changes', async () => {
    width.value = 140
    const wrapper = mount(ContentCardTags, { props: { tags: ['冒险', '友情', '日常', '同人'] }, global })
    await wrapper.get('button').trigger('click')
    width.value = 400
    await wrapper.vm.$nextTick()
    expect(wrapper.findAllComponents(NuxtLink)).toHaveLength(4)
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('true')
    await wrapper.setProps({ tags: ['新的作品'] })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('false')
    expect(wrapper.emitted('open-change')).toEqual([[true], [false]])
  })

  it('returns keyboard focus to the toggle when Escape collapses the tags', async () => {
    width.value = 140
    const wrapper = mount(ContentCardTags, { attachTo: document.body, props: { tags: ['冒险', '友情', '日常'] }, global })
    await wrapper.get('button').trigger('click')
    await wrapper.findAll('a')[2]!.trigger('keydown', { key: 'Escape' })
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(wrapper.get('button').element)
    wrapper.unmount()
  })
})
