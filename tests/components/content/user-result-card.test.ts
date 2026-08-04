import { mount } from '@vue/test-utils'
import UserResultCard from '../../../app/components/content/cards/UserResultCard.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function user(avatar: string | null) {
  return { id: '7', nickname: '测试用户', username: 'tester', avatar, bio: '', level: 2 }
}

describe('UserResultCard avatar safety', () => {
  it('links the whole card to the public user profile', () => {
    const wrapper = mount(UserResultCard, {
      global,
      props: { data: user(null) }
    })

    expect(wrapper.get('[data-testid="user-result-link"]').attributes('href')).toBe('/user/7')
  })

  it('upgrades a trusted legacy Tencent avatar', () => {
    const wrapper = mount(UserResultCard, {
      global,
      props: { data: user('http://thirdqq.qlogo.cn/g?b=qq&nk=7&s=100') }
    })

    expect(wrapper.get('[data-testid="user-result-avatar"] img').attributes('src'))
      .toBe('https://thirdqq.qlogo.cn/g?b=qq&nk=7&s=100')
  })

  it('uses the initial fallback for rejected external HTTP avatars', () => {
    const wrapper = mount(UserResultCard, {
      global,
      props: { data: user('http://images.example.com/avatar.png') }
    })

    expect(wrapper.find('[data-testid="user-result-avatar"] img').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-result-avatar"] span').text()).toBe('测')
  })
})
