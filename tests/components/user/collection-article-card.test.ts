import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import CollectionArticleCard from '../../../app/components/user/CollectionArticleCard.vue'
import type { UserContentItem } from '../../../app/features/content/api/userContent'
import { resetNuxtImportMocks, useI18n } from '../../mocks/nuxt-imports'

function makeItem(overrides: Partial<UserContentItem> = {}): UserContentItem {
  return {
    id: 42,
    authorId: 7,
    title: '星夜漫游',
    coverUrl: null,
    summary: null,
    type: 'LITERATURE',
    viewCount: 10,
    likeCount: 2,
    commentCount: 1,
    favoriteCount: 3,
    createdAt: '2026-09-01T00:00:00Z',
    authorNickname: '星光作者',
    authorAvatar: null,
    tags: [],
    ...overrides
  }
}

const global = {
  stubs: {
    MixedContentCard: { props: ['item'], template: '<article data-testid="mixed-card">{{ item.title }}</article>' },
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

describe('CollectionArticleCard menu accessibility labels', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('includes the trimmed item title in both trigger and menu surface aria-labels across locales', async () => {
    const wrapper = mount(CollectionArticleCard, {
      attachTo: document.body,
      props: {
        item: makeItem({ id: 42, title: '  星夜漫游  ' }),
        canManage: true
      },
      global
    })

    const trigger = wrapper.get('[data-testid="collection-card-menu-42"]')
    expect(trigger.attributes('aria-label')).toBe('「星夜漫游」的收藏操作')

    await trigger.trigger('click')
    const menuSurface = document.body.querySelector('[role="menu"]')
    expect(menuSurface?.getAttribute('aria-label')).toBe('「星夜漫游」的收藏操作')
    wrapper.unmount()

    const { setLocale } = useI18n()
    setLocale('en-US')
    const enWrapper = mount(CollectionArticleCard, {
      attachTo: document.body,
      props: {
        item: makeItem({ id: 43, title: '  Starry Night  ' }),
        canManage: true
      },
      global
    })

    const enTrigger = enWrapper.get('[data-testid="collection-card-menu-43"]')
    expect(enTrigger.attributes('aria-label')).toBe('Collection actions for “Starry Night”')

    await enTrigger.trigger('click')
    const enMenuSurface = document.body.querySelector('[role="menu"]')
    expect(enMenuSurface?.getAttribute('aria-label')).toBe('Collection actions for “Starry Night”')
    enWrapper.unmount()
  })

  it('falls back to the generic menuLabel when item title is blank or whitespace-only', () => {
    for (const title of ['', '   \t\n  ']) {
      const zhWrapper = mount(CollectionArticleCard, {
        props: {
          item: makeItem({ id: 50, title }),
          canManage: true
        },
        global
      })
      expect(zhWrapper.get('[data-testid="collection-card-menu-50"]').attributes('aria-label')).toBe('作品收藏操作')
      zhWrapper.unmount()
    }

    const { setLocale } = useI18n()
    setLocale('en-US')
    const enWrapper = mount(CollectionArticleCard, {
      props: {
        item: makeItem({ id: 51, title: '   ' }),
        canManage: true
      },
      global
    })
    expect(enWrapper.get('[data-testid="collection-card-menu-51"]').attributes('aria-label')).toBe('Collection item actions')
    enWrapper.unmount()
  })
})
