import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks, useState } from '#imports'
import AppFooter from '../../../app/components/layout/AppFooter.vue'
import IndexPage from '../../../app/pages/index.vue'
import { normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

describe('AppFooter', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useSiteSettings().settings.value = normalizePublicSettings({})
    useState<string | null>('footer-quote-text').value = null
  })
  afterEach(() => { useSiteSettings().settings.value = normalizePublicSettings({}) })

  it('links to the handbook and its frequently read documents', () => {
    const wrapper = mount(AppFooter, { global })

    expect(wrapper.text()).toContain('© EUFrameNext')
    expect(wrapper.get('[data-testid="footer-documents"]').attributes('href')).toBe('/docs')
    expect(wrapper.get('[data-testid="footer-about"]').attributes('href')).toBe('/docs/about')
    expect(wrapper.get('[data-testid="footer-privacy"]').attributes('href')).toBe('/docs/privacy-policy')
    expect(wrapper.get('[data-testid="footer-terms"]').attributes('href')).toBe('/docs/user-agreement')
    expect(wrapper.get('nav').text()).not.toContain('联系我们')
  })

  it('retains a working contact link when the site has a contact email', () => {
    useSiteSettings().settings.value = normalizePublicSettings({ site: { contactEmail: 'support@example.test' } })
    const wrapper = mount(AppFooter, { global })
    expect(wrapper.get('a[href="mailto:support@example.test"]').text()).toBe('联系我们')
  })

  it('hides an empty or disabled quote library without leaving a placeholder', async () => {
    const wrapper = mount(AppFooter, { global })
    expect(wrapper.find('[data-testid="footer-quote"]').exists()).toBe(false)
    useSiteSettings().settings.value = normalizePublicSettings({ quotes: { enabled: false, entries: [{ text: '未启用', source: '' }] } })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="footer-quote"]').exists()).toBe(false)
  })

  it('renders quote text safely and keeps a selection through a settings refresh', async () => {
    const entries = [{ text: '<img src=x onerror=alert(1)>', source: '<b>出处</b>' }, { text: '另一句话', source: '' }]
    useSiteSettings().settings.value = normalizePublicSettings({ quotes: { enabled: true, entries } })
    const wrapper = mount(AppFooter, { global })
    await wrapper.vm.$nextTick()
    const first = wrapper.get('[data-testid="footer-quote-text"]').text()
    await wrapper.get('[data-testid="footer-quote"]').trigger('click')
    const selected = wrapper.get('[data-testid="footer-quote-text"]').text()
    expect(selected).not.toBe(first)
    useSiteSettings().settings.value = normalizePublicSettings({ quotes: { enabled: true, entries } })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="footer-quote-text"]').text()).toBe(selected)
    expect(wrapper.get('[data-testid="footer-quote"]').find('img, b').exists()).toBe(false)
    expect(wrapper.find('[data-testid="footer-quote-next"]').exists()).toBe(false)
  })
})

describe('IndexPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 首页 mount 时会调用 useContentFeed -> $fetch，给一个永挂的 Promise，
    // 让 showSkeleton 一直 true，方便断言骨架瀑布流。
    ;(globalThis as Record<string, unknown>).$fetch = vi.fn(() => new Promise(() => {}))
  })

  it('renders clean portal placeholder content', async () => {
    const wrapper = mount(IndexPage, {
      global
    })
    // 等 onMounted -> loadInitial 触发，让 pending 翻成 true、骨架瀑布流出现
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="home-root"]').classes()).not.toContain('space-y-5')
    expect(wrapper.get('[data-testid="home-hero-frame"]').classes()).toEqual(
      expect.arrayContaining(['-m-4', 'sm:-m-5'])
    )
    expect(wrapper.get('[data-testid="home-hero"]').text()).toContain('EUFRAME NEXT')
    expect(wrapper.get('[data-testid="home-hero"]').classes()).not.toContain('shadow-sm')
    expect(wrapper.get('[data-testid="home-hero"]').classes()).not.toContain('h-52')
    expect(wrapper.get('[data-testid="home-hero"]').classes()).not.toContain('h-64')
    expect(wrapper.get('[data-testid="home-hero"]').classes()).toContain('sm:h-72')
    expect(wrapper.get('[data-testid="home-hero"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'flex-col', 'justify-end'])
    )
    expect(wrapper.get('[data-testid="home-hero"]').classes()).not.toContain('pt-10')
    expect(wrapper.find('[data-testid="home-hero-transition"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="home-content-surface"]').classes()).toEqual(
      expect.arrayContaining(['bg-slate-50', 'dark:bg-slate-950'])
    )
    expect(wrapper.get('[data-testid="home-content-surface"]').classes()).not.toContain('rounded-t-3xl')
    expect(wrapper.get('[data-testid="home-content-surface"]').classes()).not.toContain('sm:rounded-t-[2rem]')
    expect(wrapper.get('[data-testid="home-channel-panel"]').classes()).not.toContain('rounded-b-lg')
    // The sticky tabs need an opaque theme surface so scrolling cards cannot show through.
    expect(wrapper.get('[data-testid="home-channel-panel"]').classes()).toEqual(
      expect.arrayContaining(['sticky', 'bg-[var(--md-sys-color-surface)]'])
    )
    expect(wrapper.get('[data-testid="home-channel-panel"]').classes()).not.toContain('bg-slate-50/95')
    expect(wrapper.get('[data-testid="home-channel-panel"]').classes()).toContain('mt-2')
    expect(wrapper.get('[data-testid="home-recommended-button"]').classes()).toContain('bg-blue-50')
    expect(wrapper.get('[data-testid="home-recommended-button"]').classes()).toEqual(expect.arrayContaining(['h-10', 'rounded-full', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-testid="home-latest-button"]').classes()).toEqual(expect.arrayContaining(['h-10', 'rounded-full', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-testid="home-following-button"]').classes()).toEqual(expect.arrayContaining(['h-10', 'rounded-full', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-testid="home-following-button"]').text()).toContain('关注')
    expect(wrapper.get('[data-testid="home-following-button"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="home-refresh-button"]').text()).toContain('换一换')
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').classes()).toContain('mt-6')
    // 没有真实数据时显示当前频道的骨架瀑布流，而不是固定的 7 张静态卡 + 2 张插卡
    expect(wrapper.get('[data-testid="home-card-waterfall-skeleton-recommended"]').classes()).toEqual(
      expect.arrayContaining(['columns-2', 'sm:columns-2', 'xl:columns-4'])
    )
    expect(wrapper.findAll('[data-testid="mixed-content-card-skeleton"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="home-card-waterfall-recommended"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-insert-card"]').exists()).toBe(false)
  })
})
