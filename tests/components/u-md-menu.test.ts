import { mount } from '@vue/test-utils'
import UMdMenu from '../../app/components/UMdMenu.vue'

const items = [
  { key: 'video', label: 'Video', icon: 'i-lucide-video' },
  { key: 'music', label: 'Music', icon: 'i-lucide-music' },
  { key: 'disabled', label: 'Disabled', disabled: true }
]

function mountMenu() {
  return mount(UMdMenu, {
    attachTo: document.body,
    props: { items, ariaLabel: 'Create work', testId: 'publish-menu' },
    slots: { trigger: '<span>New work</span>' },
    global: { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
  })
}

describe('UMdMenu', () => {
  it('exposes menu ARIA and selects with keyboard', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-testid="publish-menu"]')

    expect(trigger.attributes('aria-haspopup')).toBe('menu')
    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await wrapper.vm.$nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[role="menu"]').attributes('id')).toBe(trigger.attributes('aria-controls'))
    expect(wrapper.findAll('[role="menuitem"]')).toHaveLength(3)
    expect(document.activeElement?.textContent).toContain('Video')

    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'End' })
    expect(document.activeElement?.textContent).toContain('Music')
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'music' })
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    wrapper.unmount()
  })

  it('supports Home, Arrow, Space, Escape, Tab and outside close', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-testid="publish-menu"]')

    await trigger.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement?.textContent).toContain('Music')
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Home' })
    expect(document.activeElement?.textContent).toContain('Video')
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' })
    await wrapper.get('[role="menu"]').trigger('keydown', { key: ' ' })
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'music' })

    await trigger.trigger('keydown', { key: 'Enter' })
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    await trigger.trigger('click')
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Tab' })
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    await trigger.trigger('click')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
