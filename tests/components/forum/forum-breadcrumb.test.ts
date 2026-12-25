import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ForumBreadcrumb from '../../../app/components/forum/ForumBreadcrumb.vue'

const global = {
  stubs: {
    NuxtLink: {
      props: ['to'],
      template: '<a :href="typeof to === \'string\' ? to : `${to.path}?board=${to.query?.board ?? \'\'}`"><slot /></a>'
    }
  }
}

describe('ForumBreadcrumb', () => {
  it('renders the community root and MDUI tonal board capsule with board icon and category tooltip', () => {
    const wrapper = mount(ForumBreadcrumb, {
      props: {
        boardSlug: 'canon',
        boardName: '正剧交流',
        boardIcon: 'i-lucide-tv',
        boardCategoryName: '小马交流'
      },
      global
    })

    const nav = wrapper.get('[data-testid="forum-breadcrumb"]')
    expect(nav.element.tagName).toBe('NAV')
    expect(nav.attributes('aria-label')).toBe('社区路径导航')

    const root = wrapper.get('[data-testid="forum-breadcrumb-root"]')
    expect(root.attributes('href')).toBe('/community')
    expect(root.text()).toContain('社区讨论')

    const board = wrapper.get('[data-testid="forum-breadcrumb-board"]')
    expect(board.attributes('href')).toBe('/community?board=canon')
    expect(board.attributes('title')).toBe('小马交流 · 正剧交流')
    expect(board.text()).toContain('正剧交流')
  })

  it('renders a static current-page segment for forum subpages like board directory and moderation queue', () => {
    const wrapper = mount(ForumBreadcrumb, {
      props: { currentLabel: '版块目录' },
      global
    })

    expect(wrapper.find('[data-testid="forum-breadcrumb-board"]').exists()).toBe(false)
    const current = wrapper.get('[data-testid="forum-breadcrumb-current"]')
    expect(current.attributes('aria-current')).toBe('page')
    expect(current.text()).toBe('版块目录')
  })
})
