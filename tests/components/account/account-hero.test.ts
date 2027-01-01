import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AccountHero from '../../../app/components/account/AccountHero.vue'
import ProfileHero from '../../../app/components/user/ProfileHero.vue'
import type { UserProfileVO } from '../../../app/features/user/api/profile'
import { UI_TRANSITION_MS } from '../../../app/utils/uiMotion'

const cropper = vi.hoisted(() => ({
  mountedCount: 0,
  lastProps: null as Record<string, unknown> | null,
  emitCropped: null as ((blob: Blob) => void) | null,
  emitUpdateOpen: null as ((value: boolean) => void) | null
}))

vi.mock('../../../app/components/shared/ImageCropperDialog.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'ImageCropperDialog',
    props: ['open', 'file', 'aspectRatio', 'maxOutputSize', 'outputMime', 'title'],
    emits: ['cropped', 'update:open'],
    setup(props, { emit }) {
      cropper.mountedCount += 1
      return () => {
        cropper.lastProps = { ...props }
        cropper.emitCropped = (blob: Blob) => emit('cropped', blob)
        cropper.emitUpdateOpen = (value: boolean) => emit('update:open', value)
        return h('div', { 'data-testid': 'cropper-stub' })
      }
    }
  })
}))

const profileActions = vi.hoisted(() => ({
  update: vi.fn<(payload: Record<string, unknown>) => Promise<void>>(async () => undefined)
}))

vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    update: profileActions.update
  })
}))

const uploader = vi.hoisted(() => ({
  upload: vi.fn<(file: File) => Promise<string>>(async () => 'https://cdn.example/uploaded.jpg')
}))

vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({
    upload: uploader.upload
  })
}))

const feedback = vi.hoisted(() => ({
  success: vi.fn<(msg: string) => void>(),
  error: vi.fn<(msg: string) => void>()
}))

vi.mock('../../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => feedback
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
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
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
    cropper.mountedCount = 0
    cropper.lastProps = null
    cropper.emitCropped = null
    cropper.emitUpdateOpen = null
    profileActions.update.mockClear()
    uploader.upload.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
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

  it('defers mounting ImageCropperDialog until an image is picked and unmounts cleanly after cropping', async () => {
    const wrapper = mountAccountHero()

    expect(cropper.mountedCount).toBe(0)
    expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(false)

    const avatarInput = wrapper.findAll('input[type="file"]')[0]!
    const file = new File(['avatar'], 'avatar.png', { type: 'image/png' })
    Object.defineProperty(avatarInput.element, 'files', { value: [file], configurable: true })
    await avatarInput.trigger('change')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(cropper.mountedCount).toBe(1)
    expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(true)
    expect(cropper.lastProps).toMatchObject({ open: true, file, aspectRatio: 1, maxOutputSize: 512 })

    cropper.emitCropped!(new Blob(['cropped'], { type: 'image/jpeg' }))
    cropper.emitUpdateOpen!(false)
    await flushPromises()

    expect(uploader.upload).toHaveBeenCalledTimes(1)
    expect(profileActions.update).toHaveBeenCalledWith({ avatar: 'https://cdn.example/uploaded.jpg' })
    expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('resets pickedFile and unmounts ImageCropperDialog after the close transition on cancel', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mountAccountHero()
      const bannerInput = wrapper.findAll('input[type="file"]')[1]!
      const file = new File(['banner'], 'banner.png', { type: 'image/png' })
      Object.defineProperty(bannerInput.element, 'files', { value: [file], configurable: true })
      await bannerInput.trigger('change')
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(true)
      expect(cropper.lastProps).toMatchObject({ open: true, file, aspectRatio: 16 / 5, maxOutputSize: 2048 })

      cropper.emitUpdateOpen!(false)
      await nextTick()
      // Remains mounted during dialog leave transition so closing animation is not cut off
      expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(true)

      vi.advanceTimersByTime(UI_TRANSITION_MS.dialog.leave)
      await nextTick()
      expect(wrapper.find('[data-testid="cropper-stub"]').exists()).toBe(false)

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
