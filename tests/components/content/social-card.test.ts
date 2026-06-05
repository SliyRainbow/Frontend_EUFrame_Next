import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import SocialCard from '../../../app/components/content/cards/SocialCard.vue'
import type { SocialCardData } from '../../../app/mocks/sample-content'

const stubs = { UIcon: { props: ['name'], template: '<span :name="name" />' } }
const baseSample: SocialCardData = {
  id: 's1', user: 'User_1', avatarHue: 120, ago: '2 小时前',
  title: '话题示例', body: '示例帖子内容', thumbs: [10, 50, 90], likes: 130, comments: 25, shares: 7
}

describe('SocialCard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders user, time, title, body and counts', () => {
    const wrapper = mount(SocialCard, { props: { data: baseSample }, global: { stubs } })
    expect(wrapper.get('[data-testid="social-card-user"]').text()).toBe('User_1')
    expect(wrapper.get('[data-testid="social-card-ago"]').text()).toBe('2 小时前')
    expect(wrapper.get('[data-testid="social-card-title"]').text()).toBe('话题示例')
    expect(wrapper.get('[data-testid="social-card-body"]').text()).toContain('示例帖子内容')
    expect(wrapper.get('[data-testid="social-card-likes"]').text()).toContain('130')
    expect(wrapper.get('[data-testid="social-card-comments"]').text()).toContain('25')
    expect(wrapper.get('[data-testid="social-card-shares"]').text()).toContain('7')
    expect(wrapper.findAll('[data-testid="social-card-thumb"]')).toHaveLength(3)
  })

  it('hides thumbnail strip when no thumbs', () => {
    const wrapper = mount(SocialCard, { props: { data: { ...baseSample, thumbs: [] } }, global: { stubs } })
    expect(wrapper.find('[data-testid="social-card-thumbs"]').exists()).toBe(false)
  })
})
