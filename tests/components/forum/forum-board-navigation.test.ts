import { mount } from '@vue/test-utils'
import ForumBoardNavigation from '../../../app/components/forum/ForumBoardNavigation.vue'
import type { ForumBoard } from '../../../app/features/forum/api/forum'

const board = (id: string, slug: string, categorySlug: string, categoryName: string) => ({
  id, slug, name: `版块${id}`, description: `简介${id}`, categorySlug, categoryName, topicCount: Number(id)
}) as ForumBoard
const global = { stubs: {
  UIcon: { props: ['name'], template: '<span :name="name" />' },
  NuxtLink: { name: 'NuxtLink', props: ['to'], template: '<a><slot /></a>' }
} }
const props = {
  activeBoard: 'water', filter: 'question' as const, sort: 'hot' as const,
  boards: [board('1', 'water', 'general', '综合'), board('2', 'unassigned', '', ''), board('3', 'canon', 'pony', '小马')]
}

describe('ForumBoardNavigation', () => {
  it('groups the directory without hiding boards and places uncategorized boards last', () => {
    const wrapper = mount(ForumBoardNavigation, { props, global })
    expect(wrapper.findAll('h3').map(heading => heading.text())).toEqual(['综合', '小马', '未分类'])
    expect(wrapper.findAll('[data-testid^="forum-board-link-"]').map(link => link.attributes('data-testid')))
      .toEqual(['forum-board-link-water', 'forum-board-link-canon', 'forum-board-link-unassigned'])
    expect(wrapper.text()).toContain('简介1')
    expect(wrapper.text()).toContain('1 主题')
  })

  it('preserves filter and sort when navigating or clearing the board', () => {
    const wrapper = mount(ForumBoardNavigation, { props, global })
    const links = wrapper.findAllComponents({ name: 'NuxtLink' })
    expect(links.find(link => link.attributes('data-testid') === 'forum-board-link-water')!.props('to')).toEqual({
      path: '/community', query: { board: 'water', filter: 'question', sort: 'hot' }
    })
    expect(links.find(link => link.attributes('data-testid') === 'forum-board-all')!.props('to')).toEqual({
      path: '/community', query: { filter: 'question', sort: 'hot' }
    })
    expect(wrapper.get('[data-testid="forum-board-link-water"]').attributes('aria-current')).toBe('page')
  })

  it('reflects directory changes without holding a second copy of board data', async () => {
    const wrapper = mount(ForumBoardNavigation, { props, global })
    await wrapper.setProps({ boards: [{ ...props.boards[0]!, name: '新名称', topicCount: 18 }] })
    expect(wrapper.findAll('[data-testid^="forum-board-link-"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('新名称')
    expect(wrapper.text()).toContain('18 主题')
    expect(wrapper.text()).not.toContain('版块3')
  })
})
