import { mount } from '@vue/test-utils'
import ProductPrice from '../../../app/components/commerce/ProductPrice.vue'
import { resetNuxtImportMocks } from '#imports'

describe('ProductPrice', () => {
  beforeEach(() => resetNuxtImportMocks())

  it.each([
    ['20.00', '20'], ['19.90', '19.9'], ['19.99', '19.99'], ['0.00', '0'], ['0.01', '0.01']
  ])('displays %s without redundant fraction digits', (amount, expected) => {
    const wrapper = mount(ProductPrice, { props: { amount } })
    expect(wrapper.get('[data-price-currency="money"]').text()).toBe('¥')
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe(expected)
    expect(wrapper.find('[data-price-currency="points"]').exists()).toBe(false)
  })

  it('uses the existing points icon and preserves an accessible currency label', () => {
    const wrapper = mount(ProductPrice, { props: { points: 500 } })
    expect(wrapper.find('[data-price-currency="points"]').exists()).toBe(true)
    expect(wrapper.get('[data-price-amount="points"]').text()).toBe('500')
    expect(wrapper.get('.sr-only').text()).toBe('500 积分')
    expect(wrapper.get('.product-price__option').text()).toBe('500')
    expect(wrapper.find('[data-price-currency="money"]').exists()).toBe(false)
  })

  it('preserves alternative payment options including zero prices', () => {
    const wrapper = mount(ProductPrice, { props: { amount: '0.00', points: 0 } })
    expect(wrapper.get('.sr-only').text()).toBe('¥0.00 或 0 积分')
    expect(wrapper.get('.product-price__separator').text()).toBe('或')
    expect(wrapper.findAll('[data-price-amount]').map(node => node.text())).toEqual(['0', '0'])
  })

  it('keeps monetary precision outside the numeric interpolation range', async () => {
    const wrapper = mount(ProductPrice, { props: { amount: '9007199254740993.01', animated: true } })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('9007199254740993.01')
    await wrapper.setProps({ amount: '9007199254740993.02' })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('9007199254740993.02')
    await wrapper.setProps({ amount: '20.00' })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('20')
  })
})

describe('ProductPrice lazy GSAP loading', () => {
  function stubReducedMotion(matches: boolean) {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })))
  }

  afterEach(() => {
    vi.doUnmock('gsap')
    vi.unstubAllGlobals()
  })

  it('does not load gsap for static prices or when reduced motion is enabled', async () => {
    vi.resetModules()
    stubReducedMotion(true)
    const gsapFactory = vi.fn(() => ({ gsap: { to: vi.fn() } }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyProductPrice } = await import('../../../app/components/commerce/ProductPrice.vue')

    const staticWrapper = mount(LazyProductPrice, { props: { amount: '10.00' } })
    await staticWrapper.setProps({ amount: '20.00' })
    await flushPromises()
    expect(staticWrapper.get('[data-price-amount="money"]').text()).toBe('20')
    expect(gsapFactory).not.toHaveBeenCalled()
    staticWrapper.unmount()

    const reducedWrapper = mount(LazyProductPrice, { props: { amount: '10.00', animated: true } })
    await reducedWrapper.setProps({ amount: '25.50' })
    await flushPromises()
    expect(reducedWrapper.get('[data-price-amount="money"]').text()).toBe('25.5')
    expect(gsapFactory).not.toHaveBeenCalled()
    reducedWrapper.unmount()
  })

  it('cancels stale in-flight imports on rapid updates and animates only the latest target', async () => {
    vi.resetModules()
    stubReducedMotion(false)
    const kill = vi.fn()
    const to = vi.fn((target: { cents: number, points: number }, vars: { cents: number, points: number, onComplete?: () => void }) => {
      target.cents = vars.cents
      target.points = vars.points
      vars.onComplete?.()
      return { kill }
    })
    let resolveGsap!: (mod: { gsap: { to: typeof to } }) => void
    const gsapFactory = vi.fn(() => new Promise<{ gsap: { to: typeof to } }>((resolve) => {
      resolveGsap = resolve
    }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyProductPrice } = await import('../../../app/components/commerce/ProductPrice.vue')
    const wrapper = mount(LazyProductPrice, { props: { amount: '10.00', animated: true } })

    await wrapper.setProps({ amount: '20.00' })
    await wrapper.setProps({ amount: '35.00' })

    await vi.waitFor(() => expect(gsapFactory).toHaveBeenCalledTimes(1))
    resolveGsap({ gsap: { to } })
    await flushPromises()

    expect(to).toHaveBeenCalledTimes(1)
    expect(to).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cents: 3500 }))
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('35')
    wrapper.unmount()
  })

  it('cancels in-flight gsap import on unmount', async () => {
    vi.resetModules()
    stubReducedMotion(false)
    const to = vi.fn(() => ({ kill: vi.fn() }))
    let resolveGsap!: (mod: { gsap: { to: typeof to } }) => void
    const gsapFactory = vi.fn(() => new Promise<{ gsap: { to: typeof to } }>((resolve) => {
      resolveGsap = resolve
    }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyProductPrice } = await import('../../../app/components/commerce/ProductPrice.vue')
    const wrapper = mount(LazyProductPrice, { props: { amount: '10.00', animated: true } })

    await wrapper.setProps({ amount: '20.00' })
    await vi.waitFor(() => expect(gsapFactory).toHaveBeenCalledTimes(1))

    wrapper.unmount()
    resolveGsap({ gsap: { to } })
    await flushPromises()

    expect(to).not.toHaveBeenCalled()
  })

  it('snaps to the exact target price when dynamic gsap import fails', async () => {
    vi.resetModules()
    stubReducedMotion(false)
    const gsapFactory = vi.fn(() => Promise.reject(new Error('chunk load failed')))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyProductPrice } = await import('../../../app/components/commerce/ProductPrice.vue')
    const wrapper = mount(LazyProductPrice, { props: { amount: '10.00', points: 100, animated: true } })

    await wrapper.setProps({ amount: '42.50', points: 250 })
    await flushPromises()

    expect(gsapFactory).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('42.5')
    expect(wrapper.get('[data-price-amount="points"]').text()).toBe('250')
    wrapper.unmount()
  })
})
