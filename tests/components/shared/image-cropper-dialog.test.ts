import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import ImageCropperDialog from '../../../app/components/shared/ImageCropperDialog.vue'
import { resetNuxtImportMocks, useI18n } from '../../mocks/nuxt-imports'

const moveSpy = vi.fn()
const zoomSpy = vi.fn()
const resetSpy = vi.fn()
const getResultSpy = vi.fn()

vi.mock('vue-advanced-cropper', () => ({
  Cropper: defineComponent({
    name: 'CropperStub',
    props: {
      src: { type: String, default: '' }
    },
    setup(props, { expose }) {
      expose({
        move: moveSpy,
        zoom: zoomSpy,
        reset: resetSpy,
        getResult: getResultSpy
      })
      return () => h('div', { 'data-testid': 'mock-cropper', 'data-src': props.src })
    }
  })
}))

function mountCropperDialog(overrides: Partial<{
  open: boolean
  file: File | null
  aspectRatio: number
  title: string
}> = {}) {
  const file = 'file' in overrides
    ? overrides.file ?? null
    : new File(['image-bytes'], 'avatar.png', { type: 'image/png' })

  return mount(ImageCropperDialog, {
    attachTo: document.body,
    props: {
      open: true,
      file,
      aspectRatio: 1,
      ...overrides
    },
    global: {
      stubs: {
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
      }
    }
  })
}

describe('ImageCropperDialog pan, zoom, and keyboard controls', () => {
  let teleportsEl: HTMLDivElement

  beforeEach(() => {
    resetNuxtImportMocks()
    moveSpy.mockReset()
    zoomSpy.mockReset()
    resetSpy.mockReset()
    getResultSpy.mockReset()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:crop-preview')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    teleportsEl = document.createElement('div')
    teleportsEl.id = 'teleports'
    document.body.appendChild(teleportsEl)
  })

  afterEach(() => {
    teleportsEl.remove()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('renders localized toolbar buttons and invokes cropper imperative methods on click', async () => {
    const wrapper = mountCropperDialog()

    const moveLeft = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-move-left"]')!
    const moveUp = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-move-up"]')!
    const moveDown = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-move-down"]')!
    const moveRight = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-move-right"]')!
    const zoomOut = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-zoom-out"]')!
    const zoomIn = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-zoom-in"]')!
    const resetBtn = document.body.querySelector<HTMLButtonElement>('[data-testid="cropper-reset"]')!

    expect(moveLeft.getAttribute('aria-label')).toBe('向左移动裁剪区域')
    expect(moveUp.getAttribute('aria-label')).toBe('向上移动裁剪区域')
    expect(moveDown.getAttribute('aria-label')).toBe('向下移动裁剪区域')
    expect(moveRight.getAttribute('aria-label')).toBe('向右移动裁剪区域')
    expect(zoomOut.getAttribute('aria-label')).toBe('缩小图片')
    expect(zoomIn.getAttribute('aria-label')).toBe('放大图片')
    expect(resetBtn.getAttribute('aria-label')).toBe('重置裁剪')

    moveLeft.click()
    moveUp.click()
    moveDown.click()
    moveRight.click()
    zoomOut.click()
    zoomIn.click()
    resetBtn.click()

    expect(moveSpy).toHaveBeenNthCalledWith(1, -24, 0)
    expect(moveSpy).toHaveBeenNthCalledWith(2, 0, -24)
    expect(moveSpy).toHaveBeenNthCalledWith(3, 0, 24)
    expect(moveSpy).toHaveBeenNthCalledWith(4, 24, 0)
    expect(zoomSpy).toHaveBeenNthCalledWith(1, 0.8)
    expect(zoomSpy).toHaveBeenNthCalledWith(2, 1.2)
    expect(resetSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()

    const { setLocale } = useI18n()
    setLocale('en-US')
    const enWrapper = mountCropperDialog()
    expect(document.body.querySelector('[data-testid="cropper-move-up"]')?.getAttribute('aria-label')).toBe('Move crop up')
    expect(document.body.querySelector('[data-testid="cropper-zoom-in"]')?.getAttribute('aria-label')).toBe('Zoom in')
    expect(document.body.querySelector('[data-testid="cropper-zoom-out"]')?.getAttribute('aria-label')).toBe('Zoom out')
    expect(document.body.querySelector('[data-testid="cropper-reset"]')?.getAttribute('aria-label')).toBe('Reset crop')
    enWrapper.unmount()
  })

  it('disables all adjustment buttons when file is empty or while submitting', async () => {
    const emptyWrapper = mountCropperDialog({ file: null })
    const emptyButtons = [...document.body.querySelectorAll<HTMLButtonElement>('[data-testid="cropper-toolbar"] button')]
    expect(emptyButtons).toHaveLength(7)
    for (const button of emptyButtons) {
      expect(button.disabled).toBe(true)
    }

    const stage = document.body.querySelector<HTMLElement>('[data-testid="cropper-stage"]')!
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }))
    expect(moveSpy).not.toHaveBeenCalled()
    emptyWrapper.unmount()

    // While submitting (pending toBlob promise)
    let resolveBlob: ((blob: Blob | null) => void) | null = null
    const mockCanvas = {
      width: 200,
      height: 200,
      toBlob: vi.fn((cb: (blob: Blob | null) => void) => {
        resolveBlob = cb
      })
    }
    getResultSpy.mockReturnValue({ canvas: mockCanvas })

    const submittingWrapper = mountCropperDialog()
    const confirmButton = [...document.body.querySelectorAll<HTMLButtonElement>('button')]
      .find(btn => btn.textContent?.trim() === '完成裁剪')!
    confirmButton.click()
    await submittingWrapper.vm.$nextTick()

    const toolbarButtons = [...document.body.querySelectorAll<HTMLButtonElement>('[data-testid="cropper-toolbar"] button')]
    for (const button of toolbarButtons) {
      expect(button.disabled).toBe(true)
    }

    resolveBlob?.(new Blob(['ok'], { type: 'image/jpeg' }))
    submittingWrapper.unmount()
  })

  it('handles keyboard pan/zoom/reset on the focusable stage without blocking Escape or Tab', async () => {
    const wrapper = mountCropperDialog()
    const stage = document.body.querySelector<HTMLElement>('[data-testid="cropper-stage"]')!
    expect(stage.getAttribute('tabindex')).toBe('0')

    const dispatchKey = (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
      stage.dispatchEvent(event)
      return event
    }

    expect(dispatchKey('ArrowUp').defaultPrevented).toBe(true)
    expect(dispatchKey('ArrowDown').defaultPrevented).toBe(true)
    expect(dispatchKey('ArrowLeft').defaultPrevented).toBe(true)
    expect(dispatchKey('ArrowRight').defaultPrevented).toBe(true)
    expect(dispatchKey('+').defaultPrevented).toBe(true)
    expect(dispatchKey('=').defaultPrevented).toBe(true)
    expect(dispatchKey('-').defaultPrevented).toBe(true)
    expect(dispatchKey('0').defaultPrevented).toBe(true)

    expect(moveSpy).toHaveBeenNthCalledWith(1, 0, -24)
    expect(moveSpy).toHaveBeenNthCalledWith(2, 0, 24)
    expect(moveSpy).toHaveBeenNthCalledWith(3, -24, 0)
    expect(moveSpy).toHaveBeenNthCalledWith(4, 24, 0)
    expect(zoomSpy).toHaveBeenNthCalledWith(1, 1.2)
    expect(zoomSpy).toHaveBeenNthCalledWith(2, 1.2)
    expect(zoomSpy).toHaveBeenNthCalledWith(3, 0.8)
    expect(resetSpy).toHaveBeenCalledTimes(1)

    // Modifier keys are ignored
    expect(dispatchKey('+', { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(zoomSpy).toHaveBeenCalledTimes(3)

    // Tab bubbles to ModalDialog's focus trap without being intercepted by the cropper handler
    const dialogCard = document.body.querySelector<HTMLElement>('[data-testid="cropper-dialog"]')!
    let tabReachedDialog = false
    dialogCard.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.defaultPrevented) tabReachedDialog = true
    }, { once: true })
    dispatchKey('Tab')
    expect(tabReachedDialog).toBe(true)

    // Escape still bubbles to ModalDialog's focus trap and closes the dialog
    dispatchKey('Escape')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('update:open')).toEqual([[false]])

    wrapper.unmount()
  })
})
