/**
 * 分级受限的引导：游客去登录（登录后默认分级更高）；已登录的人去用户中心开通内容通行证。
 * 不渲染任何作品信息。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ContentRatingGate from '../../../app/components/content/detail/ContentRatingGate.vue'

const auth = vi.hoisted(() => ({ loggedIn: null as null | { value: boolean } }))
vi.mock('../../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const loggedIn = ref(false)
  auth.loggedIn = loggedIn
  return { useAuthSession: () => ({ isAuthenticated: loggedIn }) }
})

const navigation = vi.hoisted(() => ({ goToAuthPage: vi.fn() }))
vi.mock('../../../app/composables/auth/useAuthNavigation', () => ({ useAuthNavigation: () => navigation }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('ContentRatingGate', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    navigation.goToAuthPage.mockReset()
  })

  it('sends a guest to log in', async () => {
    auth.loggedIn!.value = false
    const wrapper = mount(ContentRatingGate, { global })

    await wrapper.get('[data-testid="content-rating-gate-login"]').trigger('click')
    expect(navigation.goToAuthPage).toHaveBeenCalledWith('login')
    expect(wrapper.find('[data-testid="content-rating-gate-pass"]').exists()).toBe(false)
  })

  it('sends a member to get a content pass', () => {
    auth.loggedIn!.value = true
    const wrapper = mount(ContentRatingGate, { global })

    const link = wrapper.get('[data-testid="content-rating-gate-pass"]')
    expect(link.attributes('href')).toBe('/account/content-pass')
    expect(link.text()).toBe('开通内容通行证')
    expect(wrapper.text()).toContain('开通内容通行证后即可浏览')
    expect(wrapper.find('[data-testid="content-rating-gate-login"]').exists()).toBe(false)
  })
})
