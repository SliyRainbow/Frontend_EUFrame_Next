/**
 * 未保存修改的离开确认：守卫挂在当前路由记录上，测试里从 routeLeaveGuards 取出来直接调用，模拟一次站内跳转。
 */
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, routeLeaveGuards } from '#imports'
import UnsavedChangesGuard from '../../../app/components/ui/UnsavedChangesGuard.vue'

const global = {
  stubs: {
    ModalDialog: {
      props: ['open', 'title'],
      emits: ['close'],
      template: '<div v-if="open"><p>{{ title }}</p><slot /><slot name="actions" /></div>'
    },
    'md-text-button': { template: '<button type="button"><slot /></button>' },
    'md-filled-button': { template: '<button type="button"><slot /></button>' }
  }
}

function leave(): unknown {
  const guard = routeLeaveGuards.at(-1)
  if (!guard) throw new Error('no route leave guard registered')
  return guard()
}

// 挂着的守卫会留下 beforeunload 监听，每个用例结束都卸掉
enableAutoUnmount(afterEach)

describe('UnsavedChangesGuard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('lets the navigation through when nothing is unsaved', () => {
    const wrapper = mount(UnsavedChangesGuard, { props: { dirty: false }, global })
    expect(leave()).toBe(true)
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(false)
  })

  it('holds the navigation until the author chooses to stay', async () => {
    const wrapper = mount(UnsavedChangesGuard, { props: { dirty: true }, global })
    const decision = leave() as Promise<boolean>
    await nextTick()
    expect(wrapper.get('[data-testid="unsaved-changes-dialog"]').text()).toContain('离开此页面？')

    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(decision).resolves.toBe(false)
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(false)
  })

  it('continues the navigation when the author chooses to leave', async () => {
    const wrapper = mount(UnsavedChangesGuard, { props: { dirty: true }, global })
    const decision = leave() as Promise<boolean>
    await nextTick()
    await wrapper.get('[data-testid="unsaved-changes-leave"]').trigger('click')
    await expect(decision).resolves.toBe(true)
  })

  it('answers a superseded question with "stay" so only the latest navigation is pending', async () => {
    mount(UnsavedChangesGuard, { props: { dirty: true }, global })
    const first = leave() as Promise<boolean>
    const second = leave() as Promise<boolean>
    await expect(first).resolves.toBe(false)
    expect(second).toBeInstanceOf(Promise)
  })

  it('asks the browser to confirm closing the tab only while dirty', async () => {
    const wrapper = mount(UnsavedChangesGuard, { props: { dirty: false }, global })
    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)

    await wrapper.setProps({ dirty: true })
    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)

    wrapper.unmount()
    const afterUnmount = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(afterUnmount)
    expect(afterUnmount.defaultPrevented).toBe(false)
  })
})
