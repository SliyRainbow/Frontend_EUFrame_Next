/**
 * 推荐关注列表（关注流空态里、宽屏侧栏里）。
 *
 * 钉住：关注走幂等的「设置为已关注」而不是翻转——列表是几秒前取的，翻转会把「关注」翻成取关；
 * 在途状态逐张卡记：被点的那张转圈，其余照样能点，连着关注几位不会被吞掉；
 * 关注成功后向上层报告，由上层移除这张卡并重新取动态；失败时按钮放开，让人能再试一次。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import SuggestedCreatorList from '../../../app/components/feed/SuggestedCreatorList.vue'
import type { SuggestedCreator } from '../../../app/features/discovery/model/followingTimeline'

const setFollowing = vi.fn()
vi.mock('../../../app/features/user/api/follow', () => ({
  setFollowing: (...args: unknown[]) => setFollowing(...args)
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function creator(id: string, overrides: Partial<SuggestedCreator> = {}): SuggestedCreator {
  return { id, displayName: `创作者 ${id}`, avatarUrl: '', bio: '', level: 3, works: 12, likes: 34, ...overrides }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

async function settle() {
  await nextTick()
  await nextTick()
}

describe('SuggestedCreatorList', () => {
  beforeEach(() => { setFollowing.mockReset() })

  it('lists creators with their work statistics and a link to the profile', () => {
    const wrapper = mount(SuggestedCreatorList, { props: { creators: [creator('10')] }, global })

    expect(wrapper.findAll('[data-testid="suggested-creator"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="suggested-creator"]').text()).toContain('12 个作品 · 34 获赞')
    expect(wrapper.get('a').attributes('href')).toBe('/user/10')
  })

  it('follows with an explicit intent rather than a flip', async () => {
    setFollowing.mockResolvedValueOnce({ followed: true })
    const wrapper = mount(SuggestedCreatorList, { props: { creators: [creator('10')] }, global })

    await wrapper.get('[data-testid="suggested-creator-follow"]').trigger('click')
    await settle()

    expect(setFollowing).toHaveBeenCalledWith('10', true, expect.anything())
    expect(wrapper.emitted('followed')).toEqual([['10']])
  })

  it('locks only the pressed button, so several creators can be followed back to back', async () => {
    const first = deferred<{ followed: boolean }>()
    const second = deferred<{ followed: boolean }>()
    setFollowing.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const wrapper = mount(SuggestedCreatorList, {
      props: { creators: [creator('10'), creator('11')] },
      global
    })

    const buttons = wrapper.findAll('[data-testid="suggested-creator-follow"]')
    await buttons[0]!.trigger('click')
    expect(buttons[0]!.attributes('disabled')).toBeDefined()
    expect(buttons[1]!.attributes('disabled')).toBeUndefined()

    // 第一张还在途时点第二张：必须真的发出去，而不是被「请求处理中」吞掉
    await buttons[1]!.trigger('click')
    expect(setFollowing).toHaveBeenCalledTimes(2)

    second.resolve({ followed: true })
    first.resolve({ followed: true })
    await settle()
    expect(wrapper.emitted('followed')).toEqual([['11'], ['10']])
  })

  it('releases the button and keeps the card when the request fails', async () => {
    setFollowing.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(SuggestedCreatorList, { props: { creators: [creator('10')] }, global })

    await wrapper.get('[data-testid="suggested-creator-follow"]').trigger('click')
    await settle()

    expect(wrapper.emitted('followed')).toBeUndefined()
    expect(wrapper.get('[data-testid="suggested-creator-follow"]').attributes('disabled')).toBeUndefined()
  })

  it('shows placeholders while loading and a plain note when there is nobody to suggest', () => {
    const loading = mount(SuggestedCreatorList, { props: { creators: [], pending: true }, global })
    expect(loading.find('[data-testid="suggested-creators-skeleton"]').exists()).toBe(true)

    const empty = mount(SuggestedCreatorList, { props: { creators: [], pending: false }, global })
    expect(empty.get('[data-testid="suggested-creators-empty"]').text()).toContain('暂时没有可推荐的创作者')
  })

  it('stacks into a single column in the sidebar and a grid in the page body', () => {
    const body = mount(SuggestedCreatorList, { props: { creators: [creator('10')] }, global })
    const sidebar = mount(SuggestedCreatorList, { props: { creators: [creator('10')], dense: true }, global })

    expect(body.get('ul').classes()).toContain('sm:grid-cols-2')
    expect(sidebar.get('ul').classes()).not.toContain('sm:grid-cols-2')
    // 侧栏窄，按钮省掉加号，把宽度让给统计数字
    expect(body.find('[data-testid="suggested-creator-follow"] [data-icon="i-lucide-plus"]').exists()).toBe(true)
    expect(sidebar.find('[data-testid="suggested-creator-follow"] [data-icon="i-lucide-plus"]').exists()).toBe(false)
    expect(sidebar.get('[data-testid="suggested-creator-follow"]').text()).toBe('关注')
  })

  it('keeps large statistics short', () => {
    const wrapper = mount(SuggestedCreatorList, {
      props: { creators: [creator('10', { works: 128, likes: 23456 })] },
      global
    })

    expect(wrapper.get('[data-testid="suggested-creator"]').text()).toContain('128 个作品 · 2.3万 获赞')
  })
})
