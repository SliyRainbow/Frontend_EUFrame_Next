import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import CommunityPage from '../../app/pages/community.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('CommunityPage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(CommunityPage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('社区讨论')
  })

  it('renders default tabs plus 我的关注', () => {
    const wrapper = mount(CommunityPage, { global })
    expect(wrapper.find('[data-testid="channel-tab-hot"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="channel-tab-latest"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="channel-tab-follow"]').text()).toContain('我的关注')
  })

  it('does not ship fabricated forum posts before the forum backend is implemented', () => {
    const wrapper = mount(CommunityPage, { global })
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('建设中')
    expect(wrapper.find('[data-testid="social-card-title"]').exists()).toBe(false)
  })
})
