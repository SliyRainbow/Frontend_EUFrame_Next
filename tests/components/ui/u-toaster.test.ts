import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { navigateTo, resetNuxtAppMock, resetNuxtImportMocks } from '#imports'
import UToaster from '../../../app/components/ui/UToaster.vue'
import { useToast } from '../../../app/composables/ui/useToast'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

describe('UToaster accessibility and dismissal', () => {
  beforeEach(() => {
    resetNuxtAppMock()
    resetNuxtImportMocks()
  })

  it('renders role="status" without click dismissal on article and dismisses via dedicated close button', async () => {
    const { add, toasts } = useToast()
    toasts.value = []
    add({ title: '已保存', description: '内容更新成功' })

    const wrapper = mount(UToaster, { global })
    await nextTick()

    const region = wrapper.get('.md3-toast-region')
    expect(region.attributes('aria-live')).toBe('polite')

    const article = wrapper.get('article.md3-toast')
    expect(article.attributes('role')).toBe('status')

    // Clicking the toast container itself must NOT dismiss the toast
    await article.trigger('click')
    await nextTick()
    expect(wrapper.findAll('article.md3-toast')).toHaveLength(1)

    // Dedicated native close button has an accessible name and dismisses the toast
    const closeBtn = wrapper.get('[data-testid="md3-toast-close"]')
    expect(closeBtn.element.tagName).toBe('BUTTON')
    expect(closeBtn.attributes('type')).toBe('button')
    expect(closeBtn.attributes('aria-label')).toBeTruthy()

    await closeBtn.trigger('click')
    await nextTick()
    expect(wrapper.findAll('article.md3-toast')).toHaveLength(0)
    wrapper.unmount()
  })

  it('renders toast.action alongside the close button as non-nested siblings and triggers action cleanly', async () => {
    const { add, toasts } = useToast()
    toasts.value = []
    const onClick = vi.fn()
    add({
      title: '草稿已移入回收站',
      action: { label: '查看', to: '/creator', onClick }
    })

    const wrapper = mount(UToaster, { global })
    await nextTick()

    const actionBtn = wrapper.get('[data-testid="md3-toast-action"]')
    const closeBtn = wrapper.get('[data-testid="md3-toast-close"]')

    expect(actionBtn.element.tagName).toBe('BUTTON')
    expect(actionBtn.attributes('type')).toBe('button')
    expect(actionBtn.element.contains(closeBtn.element)).toBe(false)
    expect(closeBtn.element.contains(actionBtn.element)).toBe(false)
    expect(actionBtn.element.parentElement).toBe(closeBtn.element.parentElement)

    await actionBtn.trigger('click')
    await nextTick()

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(navigateTo).toHaveBeenCalledWith('/creator')
    expect(wrapper.findAll('article.md3-toast')).toHaveLength(0)
    wrapper.unmount()
  })
})
