import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import UMdMenu from '../../app/components/ui/UMdMenu.vue'

const items = [
  { key: 'video', label: 'Video', icon: 'i-lucide-video' },
  { key: 'music', label: 'Music', icon: 'i-lucide-music' },
  { key: 'disabled', label: 'Disabled', disabled: true }
]

function mountMenu(retainTransitions = false) {
  return mount(UMdMenu, {
    attachTo: document.body,
    props: { items, ariaLabel: 'Create work', testId: 'publish-menu' },
    slots: { trigger: '<span>New work</span>' },
    global: { stubs: { ...(retainTransitions ? { transition: false } : {}), UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
  })
}

/** 菜单 Teleport 到 body，不在组件自己的 DOM 里 */
function menu(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('[role="menu"]')
}

async function pressInMenu(key: string) {
  menu()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  await nextTick()
  await nextTick()
}

describe('UMdMenu', () => {
  it('exposes menu ARIA and selects with keyboard', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-testid="publish-menu"]')

    expect(trigger.attributes('aria-haspopup')).toBe('menu')
    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(menu()?.id).toBe(trigger.attributes('aria-controls'))
    expect(menu()?.querySelectorAll('[role="menuitem"]')).toHaveLength(3)
    expect(document.activeElement?.textContent).toContain('Video')

    await pressInMenu('End')
    expect(document.activeElement?.textContent).toContain('Music')
    await pressInMenu('Enter')

    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'music' })
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger.element)
    wrapper.unmount()
  })

  it('supports Home, Arrow, Space, Escape, Tab and outside close', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-testid="publish-menu"]')

    await trigger.trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(document.activeElement?.textContent).toContain('Music')
    await pressInMenu('Home')
    expect(document.activeElement?.textContent).toContain('Video')
    await pressInMenu('ArrowDown')
    await pressInMenu(' ')
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'music' })

    await trigger.trigger('keydown', { key: 'Enter' })
    await pressInMenu('Escape')
    expect(menu()).toBeNull()

    await trigger.trigger('click')
    await pressInMenu('Tab')
    expect(menu()).toBeNull()

    await trigger.trigger('click')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(menu()).toBeNull()
    wrapper.unmount()
  })

  it('renders the surface outside clipping ancestors and keeps it open for presses inside it', async () => {
    const wrapper = mountMenu()
    await wrapper.get('[data-testid="publish-menu"]').trigger('click')
    await nextTick()

    const surface = menu()
    expect(document.body.contains(surface)).toBe(true)
    expect(wrapper.element.contains(surface)).toBe(false)
    expect(surface?.style.position).toBe('fixed')

    const item = document.body.querySelector<HTMLElement>('[data-testid="publish-menu-item-video"]')
    item?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(menu()).not.toBeNull()
    item?.click()
    await nextTick()
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'video' })
    wrapper.unmount()
  })

  it('listens for outside presses only while open', async () => {
    const add = vi.spyOn(document, 'addEventListener')
    const wrapper = mountMenu()
    expect(add.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

    await wrapper.get('[data-testid="publish-menu"]').trigger('click')
    await nextTick()
    expect(add.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)
    add.mockRestore()
    wrapper.unmount()
  })

  it('rejects keyboard selections from a disabled menu retained by its leave transition', async () => {
    const wrapper = mountMenu(true)
    await wrapper.get('[data-testid="publish-menu"]').trigger('click')
    await nextTick()
    const surface = menu()!
    await wrapper.setProps({ disabled: true })
    expect(surface.isConnected).toBe(true)
    expect(surface.hasAttribute('inert')).toBe(true)

    surface.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await nextTick()
    surface.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('select')).toBeUndefined()
    await vi.waitFor(() => expect(surface.isConnected).toBe(false))
    wrapper.unmount()
  })

  it('keeps pointer highlighting and keyboard focus on the same item', async () => {
    const wrapper = mountMenu()
    await wrapper.get('[data-testid="publish-menu"]').trigger('click')
    await nextTick()
    const menuId = wrapper.get('[data-testid="publish-menu"]').attributes('aria-controls')
    const item = document.getElementById(menuId)!.querySelector<HTMLElement>('[data-menu-index="1"]')!
    item.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
    await nextTick()
    expect(document.activeElement).toBe(item)
    wrapper.unmount()
  })

  it('expands a 7-item moderation menu to full viewport headroom without artificial 320px truncation', async () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
    const sevenItems = Array.from({ length: 7 }, (_, i) => ({
      key: `action-${i}`,
      label: `Action ${i + 1}`,
      icon: 'i-lucide-pin'
    }))
    const wrapper = mount(UMdMenu, {
      attachTo: document.body,
      props: { items: sevenItems, ariaLabel: 'Moderator actions', testId: 'mod-menu' },
      slots: { trigger: '<span>More</span>' },
      global: { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
    })

    const triggerEl = wrapper.get('[data-testid="mod-menu"]').element as HTMLElement
    vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 300, top: 180, right: 328, bottom: 208, width: 28, height: 28, x: 300, y: 180, toJSON: () => ({})
    } as DOMRect)

    await wrapper.get('[data-testid="mod-menu"]').trigger('click')
    await nextTick()
    const surface = menu()!
    expect(Number.parseInt(surface.style.maxHeight, 10)).toBeGreaterThan(600)
    wrapper.unmount()
    vi.restoreAllMocks()
  })
})
