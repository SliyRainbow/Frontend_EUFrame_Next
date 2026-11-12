import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import LoadErrorState from '../../../app/components/ui/LoadErrorState.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

describe('LoadErrorState', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('announces a localized failure and updates when the locale changes', async () => {
    const wrapper = mount(LoadErrorState, { global, attrs: { 'data-testid': 'page-load-error' } })
    expect(wrapper.get('[role="alert"]').attributes('data-testid')).toBe('page-load-error')
    expect(wrapper.get('h2').text()).toBe('暂时无法加载')
    useI18n().locale.value = 'en-US'
    await nextTick()
    expect(wrapper.get('h2').text()).toBe('Unable to load')
    expect(wrapper.get('md-filled-button').text()).toBe('Retry')
  })

  it('prevents duplicate retries while the caller is loading', async () => {
    const wrapper = mount(LoadErrorState, { global, props: { pending: true } })
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.get('md-filled-button').attributes('disabled')).toBeDefined()
    await wrapper.get('md-filled-button').trigger('click')
    expect(wrapper.emitted('retry')).toBeUndefined()
    await wrapper.setProps({ pending: false })
    await wrapper.get('md-filled-button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('keeps compact messages as text and supports navigation without a retry', () => {
    const wrapper = mount(LoadErrorState, {
      global,
      props: { compact: true, retryable: false, message: '<img src=x onerror=alert(1)>' },
      slots: { actions: '<a href="/docs">Back to documents</a>' }
    })
    expect(wrapper.find('h2').exists()).toBe(false)
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.get('p').text()).toBe('<img src=x onerror=alert(1)>')
    expect(wrapper.find('md-text-button').exists()).toBe(false)
    expect(wrapper.get('a').attributes('href')).toBe('/docs')
  })
})
