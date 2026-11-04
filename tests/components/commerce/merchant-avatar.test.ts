/**
 * 店铺头像。
 *
 * 钉住：有安全的图就画图；没有图、图不安全或加载失败就画店名首字（汉字、emoji 不被劈开，字母大写）；
 * 连店名都没有才退回店铺图标；换了图地址要重新尝试，而不是沿用上一张的失败状态。
 */
import { mount } from '@vue/test-utils'
import MerchantAvatar from '../../../app/components/commerce/MerchantAvatar.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

function avatar(props: { src: string | null; name: string | null }) {
  return mount(MerchantAvatar, { props, global })
}

describe('MerchantAvatar', () => {
  it('draws the shop avatar when there is a safe one', () => {
    const wrapper = avatar({ src: 'https://cdn.example.com/shop.png', name: '夜流的小铺' })

    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.com/shop.png')
    expect(wrapper.get('[data-testid="merchant-avatar"]').attributes('aria-hidden')).toBe('true')
  })

  it('falls back to the first character of the shop name', () => {
    expect(avatar({ src: null, name: '夜流的小铺' }).text()).toBe('夜')
    expect(avatar({ src: null, name: '  moonlit shop' }).text()).toBe('M')
    // 按码点取字：emoji 不会被劈成半个代理对
    expect(avatar({ src: null, name: '🦄独角兽' }).text()).toBe('🦄')
  })

  it('refuses an unsafe address and draws the initial instead', () => {
    const wrapper = avatar({ src: 'javascript:alert(1)', name: '夜流的小铺' })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('夜')
  })

  it('switches to the initial when the image fails, and retries when the address changes', async () => {
    const wrapper = avatar({ src: 'https://cdn.example.com/gone.png', name: '夜流的小铺' })

    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('夜')

    await wrapper.setProps({ src: 'https://cdn.example.com/new.png' })
    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.com/new.png')
  })

  it('uses the store icon only when there is neither an image nor a name', () => {
    expect(avatar({ src: null, name: null }).find('[data-icon="i-lucide-store"]').exists()).toBe(true)
  })
})
