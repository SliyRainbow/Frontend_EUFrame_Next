/**
 * 推荐设置各内页的展示组件：可选兴趣（受控的筛选 chip）、带 × 的标签组、挑兴趣的弹窗、不想看的内容。
 *
 * 钉住：chip 的选中只听调用方的，点击不让 md-filter-chip 自己翻转；标签组的 × 由调用方说明、只发出意图，
 * 正在处理的那几个不能再点；弹窗每次打开都从已选的开始，取消什么都不存，保存时带上不在可选项里的旧兴趣；
 * 不想看的三块各自发出带类别的恢复对象，没读到时是占位、读到空的写「没有」，作品能全部恢复与翻页。
 */
import { mount } from '@vue/test-utils'
import InterestPicker from '../../../app/components/recommendation/InterestPicker.vue'
import InterestSelectionDialog from '../../../app/components/recommendation/InterestSelectionDialog.vue'
import NotInterestedLists from '../../../app/components/recommendation/NotInterestedLists.vue'
import RemovableTagChips from '../../../app/components/recommendation/RemovableTagChips.vue'
import type { DismissedArticlePage, InterestOverview } from '../../../app/features/recommendation/model/recommendation'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    // ModalDialog 的内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
    Teleport: true
  }
}

describe('InterestPicker', () => {
  it('reflects the caller\'s selection and keeps the chip from flipping itself', async () => {
    const wrapper = mount(InterestPicker, {
      props: { options: [{ id: '20', name: '暮光闪闪', selected: true }, { id: '30', name: '搞笑', selected: false }] },
      global
    })
    const chip = wrapper.get('[data-testid="interest-option-30"]')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })

    chip.element.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    expect(wrapper.emitted('toggle')).toEqual([['30']])
    expect(wrapper.get('[data-testid="interest-option-20"]').attributes('selected')).toBe('true')
  })
})

describe('RemovableTagChips', () => {
  it('labels each × as the caller says, locks the pending ones and only reports the removal', () => {
    const wrapper = mount(RemovableTagChips, {
      props: {
        tags: [{ id: '3', name: '治愈' }, { id: '2', name: '暮光' }],
        label: '根据你的浏览推断',
        removeLabelKey: 'recommendation.interests.removeInferred',
        testId: 'inferred-interest',
        pending: ['2']
      },
      global
    })

    expect(wrapper.get('[data-testid="inferred-interest"]').attributes('aria-label')).toBe('根据你的浏览推断')
    const chip = wrapper.get('[data-testid="inferred-interest-3"]')
    expect(chip.attributes('label')).toBe('治愈')
    expect(chip.attributes('aria-label-remove')).toBe('不再按「治愈」推荐')
    expect(chip.attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="inferred-interest-2"]').attributes('disabled')).toBeDefined()

    // md-input-chip 的 remove 不拦下会自己把元素摘掉：必须 preventDefault，交给调用方决定
    const removal = new Event('remove', { cancelable: true })
    chip.element.dispatchEvent(removal)
    expect(removal.defaultPrevented).toBe(true)
    expect(wrapper.emitted('remove')).toEqual([[{ id: '3', name: '治愈' }]])
  })

  it('locks the whole set while a whole-list save is in flight', () => {
    const wrapper = mount(RemovableTagChips, {
      props: {
        tags: [{ id: '20', name: '暮光闪闪' }],
        label: '你选的',
        removeLabelKey: 'recommendation.interests.removeDeclared',
        testId: 'declared-interest',
        disabled: true
      },
      global
    })

    expect(wrapper.get('[data-testid="declared-interest-20"]').attributes('disabled')).toBeDefined()
  })
})

describe('InterestSelectionDialog', () => {
  const OVERVIEW: InterestOverview = {
    options: [{ id: '20', name: '暮光闪闪', selected: true }, { id: '30', name: '搞笑', selected: false }],
    // 40 已经不在可选项里了：排在后面、显示为选中，不点掉就随保存带上
    declared: [{ id: '20', name: '暮光闪闪' }, { id: '40', name: '治愈' }],
    onboardingPending: false
  }

  function mountDialog() {
    return mount(InterestSelectionDialog, { props: { open: true, overview: OVERVIEW, saving: false }, global })
  }

  it('starts from the current picks and saves them together with the ones no longer offered', async () => {
    const wrapper = mountDialog()
    expect(wrapper.get('[data-testid="interest-option-20"]').attributes('selected')).toBe('true')
    expect(wrapper.get('[data-testid="interest-option-40"]').attributes('selected')).toBe('true')
    expect(wrapper.get('[data-testid="interest-selection-count"]').text()).toBe('已选 2 个')

    await wrapper.get('[data-testid="interest-option-30"]').trigger('click')
    await wrapper.get('[data-testid="interest-option-20"]').trigger('click')
    await wrapper.get('[data-testid="interest-selection-save"]').trigger('click')

    expect(wrapper.emitted('save')).toEqual([[['40', '30']]])
  })

  it('drops a half-made choice when closed and reopened', async () => {
    const wrapper = mountDialog()
    await wrapper.get('[data-testid="interest-option-30"]').trigger('click')
    await wrapper.get('[data-testid="interest-selection-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })

    expect(wrapper.get('[data-testid="interest-option-30"]').attributes('selected')).toBeUndefined()
    expect(wrapper.emitted('save')).toBeUndefined()
  })
})

describe('NotInterestedLists', () => {
  function articles(): DismissedArticlePage {
    return {
      items: [{
        dismissedAt: '2026-09-25T01:00:00Z',
        content: {
          id: '42', authorId: '7', title: '一部作品', coverUrl: null, summary: null, type: 'VIDEO',
          viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
          createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
        }
      }],
      page: 2,
      totalPages: 3,
      totalElements: 45
    }
  }

  it('shows placeholders until loaded and says so when a list is empty', () => {
    const loading = mount(NotInterestedLists, {
      props: { tags: null, authors: null, articles: null, isRestoring: () => false, restoringAll: false },
      global
    })
    expect(loading.findAll('.ef-shimmer')).toHaveLength(3)

    const empty = mount(NotInterestedLists, {
      props: { tags: [], authors: [], articles: { items: [], page: 1, totalPages: 0, totalElements: 0 }, isRestoring: () => false, restoringAll: false },
      global
    })
    expect(empty.findAll('p').filter(p => p.text() === '没有')).toHaveLength(3)
    expect(empty.find('[data-testid="not-interested-articles-restore-all"]').exists()).toBe(false)
  })

  it('asks to restore each kind with its own target and pages through the works', async () => {
    const wrapper = mount(NotInterestedLists, {
      props: {
        tags: [{ id: '20', name: '暮光闪闪', mutedAt: '2026-09-25T01:00:00Z' }],
        authors: [{ id: '7', name: '', avatarUrl: null, mutedAt: '2026-09-25T01:00:00Z' }],
        articles: articles(),
        isRestoring: (kind: string, id: string) => kind === 'author' && id === '7',
        restoringAll: false
      },
      global
    })

    wrapper.get('[data-testid="not-interested-tag-20"]').element.dispatchEvent(new Event('remove', { cancelable: true }))
    await wrapper.get('[data-testid="not-interested-article-restore-42"]').trigger('click')
    await wrapper.get('[data-testid="not-interested-articles-restore-all"]').trigger('click')

    expect(wrapper.emitted('restore')).toEqual([
      [{ kind: 'tag', id: '20', name: '暮光闪闪' }],
      [{ kind: 'article', id: '42' }]
    ])
    expect(wrapper.emitted('restoreAll')).toHaveLength(1)
    // 没有昵称的创作者按站内统一的兜底称呼显示；正在恢复的那一位按钮置灰
    expect(wrapper.get('[data-testid="not-interested-author-7"]').text()).toContain('7')
    expect(wrapper.get('[data-testid="not-interested-author-restore-7"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('作品（45）')
    expect(wrapper.text()).toContain('第 2 / 3 页')
  })
})
