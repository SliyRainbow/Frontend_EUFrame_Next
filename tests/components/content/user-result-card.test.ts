import { flushPromises, mount } from '@vue/test-utils'
import UserResultCard from '../../../app/components/content/cards/UserResultCard.vue'
import type { SearchUser } from '../../../app/services/search/search'

const global = { stubs: {
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
} }
const user: SearchUser = { id: '7', nickname: 'Search user', username: 'search', avatar: null, bio: null, level: 1 }

it('links the whole card to the public user profile', () => {
  const wrapper = mount(UserResultCard, { props: { data: user }, global })
  expect(wrapper.get('[data-testid="user-result-link"]').attributes('href')).toBe('/user/7')
})

it('upgrades a trusted legacy Tencent avatar', () => {
  const wrapper = mount(UserResultCard, { props: { data: { ...user, avatar: 'http://thirdqq.qlogo.cn/g?b=qq&nk=7&s=100' } }, global })
  expect(wrapper.get('img').attributes('src')).toBe('https://thirdqq.qlogo.cn/g?b=qq&nk=7&s=100')
})

it('uses the neutral icon for rejected external HTTP avatars', () => {
  const wrapper = mount(UserResultCard, { props: { data: { ...user, avatar: 'http://images.example.com/avatar.png' } }, global })
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.get('[data-testid="user-result-avatar-fallback"]').attributes('data-icon')).toBe('i-lucide-user')
})

it('uses the article-style neutral user icon when the avatar is absent or fails to load', async () => {
  const wrapper = mount(UserResultCard, { props: { data: user }, global })
  expect(wrapper.get('[data-testid="user-result-avatar-fallback"]').attributes('data-icon')).toBe('i-lucide-user')
  expect(wrapper.get('[data-testid="user-result-avatar"]').attributes('style')).toBeUndefined()
  await wrapper.setProps({ data: { ...user, avatar: '/avatar.png' } })
  expect(wrapper.find('[data-testid="user-result-avatar-fallback"]').exists()).toBe(false)
  await wrapper.get('img').trigger('error')
  await flushPromises()
  expect(wrapper.find('[data-testid="user-result-avatar-fallback"]').exists()).toBe(true)
  await wrapper.setProps({ data: { ...user, avatar: '/replaced.png' } })
  expect(wrapper.get('img').attributes('src')).toBe('/replaced.png')
})
