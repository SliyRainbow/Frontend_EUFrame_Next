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

  it('renders list with at least 6 social cards', () => {
    const wrapper = mount(CommunityPage, { global })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['space-y-3'])
    )
    expect(wrapper.findAll('[data-testid="social-card-title"]').length).toBeGreaterThanOrEqual(6)
  })
})
