import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { clearError, resetNuxtImportMocks, useI18n } from '#imports'
import ErrorPage from '../../app/error.vue'

const global = {
  stubs: {
    UIcon: {
      props: ['name'],
      template: '<span :data-icon="name" />'
    }
  }
}

describe('app/error.vue', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('renders localized 404 state in zh-CN and updates reactively when locale switches to en-US', async () => {
    const wrapper = mount(ErrorPage, {
      global,
      props: {
        error: { statusCode: 404, statusMessage: 'Page not found: /missing' }
      }
    })

    const root = wrapper.get('[data-testid="branded-error-page"]')
    expect(root.attributes('data-error-status')).toBe('404')
    expect(root.attributes('data-error-category')).toBe('notFound')
    expect(wrapper.get('[data-testid="error-status-code"]').text()).toBe('404')
    expect(wrapper.get('[data-testid="error-title"]').text()).toBe('这里似乎走偏了方向')
    expect(wrapper.get('[data-testid="error-action-home"]').text()).toContain('返回首页')
    expect(wrapper.get('[data-testid="error-action-retry"]').text()).toContain('重试')
    expect(wrapper.get('[data-testid="error-link-search"]').attributes('href')).toBe('/search')
    expect(wrapper.get('[data-testid="error-link-docs"]').attributes('href')).toBe('/docs')

    useI18n().locale.value = 'en-US'
    await nextTick()

    expect(wrapper.get('[data-testid="error-title"]').text()).toBe('We could not find that page')
    expect(wrapper.get('[data-testid="error-action-home"]').text()).toContain('Return Home')
    expect(wrapper.get('[data-testid="error-action-retry"]').text()).toContain('Try Again')
    expect(wrapper.get('[data-testid="error-link-search"]').text()).toContain('Search')
    expect(wrapper.get('[data-testid="error-link-docs"]').text()).toContain('Help Center')
  })

  it('classifies 403 forbidden errors with localized guidance', async () => {
    const wrapper = mount(ErrorPage, {
      global,
      props: {
        error: { statusCode: 403, message: 'Forbidden resource' }
      }
    })

    expect(wrapper.get('[data-testid="branded-error-page"]').attributes('data-error-category')).toBe('forbidden')
    expect(wrapper.get('[data-testid="error-status-code"]').text()).toBe('403')
    expect(wrapper.get('[data-testid="error-title"]').text()).toBe('您暂时无权访问此页面')

    useI18n().locale.value = 'en-US'
    await nextTick()

    expect(wrapper.get('[data-testid="error-title"]').text()).toBe('You do not have permission to view this page')
  })

  it('classifies 5xx server errors and defaults missing/invalid status codes to 500', async () => {
    const serverWrapper = mount(ErrorPage, {
      global,
      props: {
        error: { statusCode: 503 }
      }
    })

    expect(serverWrapper.get('[data-testid="branded-error-page"]').attributes('data-error-category')).toBe('serverError')
    expect(serverWrapper.get('[data-testid="error-status-code"]').text()).toBe('503')
    expect(serverWrapper.get('[data-testid="error-title"]').text()).toBe('服务器开了一会儿小差')

    useI18n().locale.value = 'en-US'
    await nextTick()
    expect(serverWrapper.get('[data-testid="error-title"]').text()).toBe('Something went wrong on our side')

    const fallbackWrapper = mount(ErrorPage, {
      global,
      props: { error: null }
    })
    expect(fallbackWrapper.get('[data-testid="error-status-code"]').text()).toBe('500')
    expect(fallbackWrapper.get('[data-testid="branded-error-page"]').attributes('data-error-category')).toBe('serverError')
  })

  it('never leaks raw stack traces or internal backend error messages', () => {
    const internalMessage = 'FATAL: password authentication failed for user "postgres"'
    const stackTrace = 'Error: boom\n    at Object.handler (/srv/euframe/server/api/secret.ts:42:11)'
    const wrapper = mount(ErrorPage, {
      global,
      props: {
        error: {
          statusCode: 500,
          message: internalMessage,
          statusMessage: 'Internal DB Failure',
          stack: stackTrace,
          data: { sql: 'SELECT * FROM secrets' }
        }
      }
    })

    const renderedText = wrapper.text()
    expect(renderedText).not.toContain(internalMessage)
    expect(renderedText).not.toContain('Internal DB Failure')
    expect(renderedText).not.toContain('/srv/euframe/server/api/secret.ts')
    expect(renderedText).not.toContain('SELECT * FROM secrets')
  })

  it('invokes clearError with appropriate redirects for recovery actions', async () => {
    const wrapper = mount(ErrorPage, {
      global,
      props: { error: { statusCode: 404 } }
    })

    await wrapper.get('[data-testid="error-action-home"]').trigger('click')
    await flushPromises()
    expect(clearError).toHaveBeenLastCalledWith({ redirect: '/' })

    await wrapper.get('[data-testid="error-action-retry"]').trigger('click')
    await flushPromises()
    expect(clearError).toHaveBeenLastCalledWith()

    await wrapper.get('[data-testid="error-link-search"]').trigger('click')
    await flushPromises()
    expect(clearError).toHaveBeenLastCalledWith({ redirect: '/search' })

    await wrapper.get('[data-testid="error-link-docs"]').trigger('click')
    await flushPromises()
    expect(clearError).toHaveBeenLastCalledWith({ redirect: '/docs' })

    expect(clearError).toHaveBeenCalledTimes(4)
  })
})
