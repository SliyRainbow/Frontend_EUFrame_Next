import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ChannelTabs from '../../../app/components/content/navigation/ChannelTabs.vue'

const global = {
  stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } }
}

describe('ChannelTabs', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders default hot/latest tabs and refresh button', () => {
    const wrapper = mount(ChannelTabs, { global })

    expect(wrapper.get('[data-testid="channel-tabs"]').classes()).toEqual(
      expect.arrayContaining(['mt-2', 'flex', 'h-12', 'items-center', 'justify-between'])
    )
    expect(wrapper.get('[data-testid="channel-tab-hot"]').text()).toContain('热门推荐')
    expect(wrapper.get('[data-testid="channel-tab-hot"]').classes()).toContain('bg-white')
    expect(wrapper.get('[data-testid="channel-tab-hot"]').classes()).not.toContain('shadow-sm')
    expect(wrapper.get('[data-testid="channel-tab-latest"]').text()).toContain('最新发布')
    expect(wrapper.get('[data-testid="channel-refresh"]').text()).toContain('换一换')
  })

  it('renders extra tabs supplied via prop', () => {
    const wrapper = mount(ChannelTabs, {
      props: { extraTabs: [{ key: 'follow', labelKey: 'pages.community.tabs.follow' }] },
      global
    })
    expect(wrapper.get('[data-testid="channel-tab-follow"]').text()).toContain('我的关注')
  })
})
