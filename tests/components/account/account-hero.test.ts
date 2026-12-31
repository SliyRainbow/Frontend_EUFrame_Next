import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AccountHero from '../../../app/components/account/AccountHero.vue'
import ProfileHero from '../../../app/components/user/ProfileHero.vue'
import type { UserProfileVO } from '../../../app/features/user/api/profile'

vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    update: vi.fn(async () => undefined)
  })
}))

vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({
    upload: vi.fn(async () => 'https://cdn.example/uploaded.jpg')
  })
}))

vi.mock('../../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => ({
    success: vi.fn(),
    error: vi.fn()
  })
}))

const sampleProfile: UserProfileVO = {
  id: '42',
  nickname: 'Test User',
  avatar: null,
  banner: null,
  bio: 'Hello world',
  ipLocation: 'Shanghai',
  role: 'USER',
  createdAt: '2025-01-01T00:00:00Z',
  level: 3,
  experience: 120
}

const commonStubs = {
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
  ImageCropperDialog: true
}

function mountAccountHero() {
  return mount(AccountHero, {
    attachTo: document.body,
    props: { profile: sampleProfile },
    global: { stubs: commonStubs }
  })
}

describe('AccountHero', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('exposes disclosure ARIA attributes on the banner menu trigger and marks decorative icons aria-hidden', async () => {
    const wrapper = mountAccountHero()
    const trigger = wrapper.get('button[aria-haspopup="menu"]')
    const menuId = trigger.attributes('aria-controls')

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(menuId).toBeTruthy()
    expect(wrapper.find(`#${menuId}`).exists()).toBe(false)

    await trigger.trigger('click')
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('true')
    const popover = wrapper.get(`#${menuId}`)
    expect(popover.attributes('id')).toBe(menuId)

    for (const iconName of [
      'i-lucide-more-horizontal',
      'i-lucide-image-up',
      'i-lucide-camera',
      'i-lucide-external-link'
    ]) {
      expect(wrapper.get(`[data-icon="${iconName}"]`).attributes('aria-hidden')).toBe('true')
    }
  })

  it('keeps the banner menu open when focus moves into change-banner and closes on outside focusout', async () => {
    const wrapper = mountAccountHero()
    const trigger = wrapper.get('button[aria-haspopup="menu"]')
    const menuId = trigger.attributes('aria-controls')!

    await trigger.trigger('click')
    await nextTick()

    const changeBannerButton = wrapper.get(`#${menuId} button`)

    // Moving focus (e.g. via Tab) from trigger into the change-banner item keeps the menu open
    ;(trigger.element as HTMLButtonElement).focus()
    trigger.element.dispatchEvent(new FocusEvent('focusout', {
      bubbles: true,
      relatedTarget: changeBannerButton.element
    }))
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(true)

    // Moving focus outside the wrapper closes the menu
    const outsideButton = wrapper.get('button.group')
    changeBannerButton.element.dispatchEvent(new FocusEvent('focusout', {
      bubbles: true,
      relatedTarget: outsideButton.element
    }))
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(false)

    // Leaving to a non-focusable target (relatedTarget === null) also closes the menu
    await trigger.trigger('click')
    await nextTick()
    expect(wrapper.find(`#${menuId}`).exists()).toBe(true)

    trigger.element.dispatchEvent(new FocusEvent('focusout', {
      bubbles: true,
      relatedTarget: null
    }))
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(false)
  })

  it('handles outside pointerdown only while open and cleans up on unmount', async () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')

    const wrapper = mountAccountHero()
    const trigger = wrapper.get('button[aria-haspopup="menu"]')
    const menuId = trigger.attributes('aria-controls')!

    expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

    await trigger.trigger('click')
    await nextTick()
    expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)

    // Pressing inside the menu keeps it open
    const changeBannerButton = wrapper.get(`#${menuId} button`)
    changeBannerButton.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(true)

    // Pressing outside closes the menu and removes the listener
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(false)
    expect(removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)

    // Re-opening and unmounting cleans up the listener
    await trigger.trigger('click')
    await nextTick()
    wrapper.unmount()
    expect(removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(2)

    addSpy.mockRestore()
    removeSpy.mockRestore()
  })

  it('closes the banner menu on Escape and restores focus to the trigger button', async () => {
    const wrapper = mountAccountHero()
    const trigger = wrapper.get('button[aria-haspopup="menu"]')
    const menuId = trigger.attributes('aria-controls')!

    await trigger.trigger('click')
    await nextTick()

    const changeBannerButton = wrapper.get(`#${menuId} button`)
    ;(changeBannerButton.element as HTMLButtonElement).focus()
    expect(document.activeElement).toBe(changeBannerButton.element)

    await changeBannerButton.trigger('keydown', { key: 'Escape' })
    await nextTick()

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find(`#${menuId}`).exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('applies focus-visible classes on the editable avatar button and camera overlay', () => {
    const wrapper = mountAccountHero()
    const avatarButton = wrapper.get('button.group')

    expect(avatarButton.classes()).toContain('hover:ring-blue-400')
    expect(avatarButton.classes()).toContain('focus-visible:ring-blue-400')

    const overlay = avatarButton.get('div.absolute.inset-0')
    expect(overlay.classes()).toContain('group-focus-visible:bg-[var(--ef-scrim-hover)]')
    expect(overlay.classes()).toContain('group-focus-visible:opacity-100')

    // Non-clickable ProfileHero (e.g. public profile) does not apply clickable focus-visible ring
    const publicHero = mount(ProfileHero, {
      props: { profile: sampleProfile, avatarClickable: false },
      global: { stubs: commonStubs }
    })
    const staticAvatar = publicHero.get('div.group')
    expect(staticAvatar.classes()).not.toContain('focus-visible:ring-blue-400')
  })
})
