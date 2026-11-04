/**
 * 浏览历史的分组列表：按北京时间的日历日分成今天 / 昨天 / 日期，每条带看的时刻；
 * 删除只往外发事件，正在删的那条按钮置灰。
 */
import { mount } from '@vue/test-utils'
import ViewHistoryList from '../../../app/components/recommendation/ViewHistoryList.vue'
import type { ViewHistoryEntry } from '../../../app/features/recommendation/model/recommendation'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function entry(id: string, viewedAt: string, type: ContentFeedItem['type'] = 'VIDEO'): ViewHistoryEntry {
  return {
    viewedAt,
    content: {
      id, authorId: '7', title: `作品 ${id}`, coverUrl: null, summary: null, type,
      viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
      createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
    }
  }
}

describe('ViewHistoryList', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // 北京时间 2026-09-24 20:30
    vi.setSystemTime(new Date('2026-09-24T12:30:00Z'))
  })

  it('groups entries by the Beijing calendar day', () => {
    const wrapper = mount(ViewHistoryList, {
      props: {
        entries: [
          entry('1', '2026-09-24T12:00:00Z'),
          // 北京时间 09-24 00:10：按 UTC 是 09-23，但它属于今天
          entry('2', '2026-09-23T16:10:00Z', 'MUSIC'),
          entry('3', '2026-09-23T15:50:00Z'),
          entry('4', '2026-09-01T02:00:00Z', 'LITERATURE')
        ],
        removing: []
      },
      global
    })

    const days = wrapper.findAll('section')
    expect(days.map(day => day.get('h2').text())).toEqual(['今天', '昨天', '09-01'])
    expect(days[0]!.findAll('li')).toHaveLength(2)
    expect(wrapper.get('[data-testid="view-history-entry-2"]').text()).toContain('00:10')
    expect(wrapper.get('[data-testid="view-history-entry-2"]').text()).toContain('音乐')
    expect(wrapper.get('[data-testid="view-history-entry-4"] a').attributes('href')).toBe('/literature/4')
  })

  it('asks for a removal and disables the entry that is being removed', async () => {
    const wrapper = mount(ViewHistoryList, {
      props: { entries: [entry('1', '2026-09-24T12:00:00Z'), entry('2', '2026-09-24T11:00:00Z')], removing: ['2'] },
      global
    })

    await wrapper.get('[data-testid="view-history-remove-1"]').trigger('click')

    expect(wrapper.emitted('remove')).toEqual([['1']])
    expect(wrapper.get('[data-testid="view-history-remove-2"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="view-history-remove-1"]').attributes('disabled')).toBeUndefined()
  })
})
