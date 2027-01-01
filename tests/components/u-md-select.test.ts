import { mount } from '@vue/test-utils'
import UMdSelect from '../../app/components/ui/UMdSelect.vue'

const UIcon = { template: '<span aria-hidden="true" />' }
const options = [
  { value: 'PUBLIC', label: 'Public' },
  { value: 'PRIVATE', label: 'Private' },
  { value: 'UNLISTED', label: 'Unlisted' }
]

function mountSelect(props: Record<string, unknown> = {}) {
  return mount(UMdSelect, {
    attachTo: document.body,
    props: {
      modelValue: 'PUBLIC',
      options,
      label: 'Visibility',
      testId: 'visibility-select',
      ...props
    },
    global: { stubs: { UIcon } }
  })
}

describe('UMdSelect', () => {
  it('exposes combobox and listbox ARIA state and updates v-model', async () => {
    const wrapper = mountSelect()
    const trigger = wrapper.get('[role="combobox"]')

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(trigger.attributes('aria-labelledby')).toBeTruthy()
    expect(trigger.text()).toContain('Public')

    await trigger.trigger('click')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[role="listbox"]').attributes('id')).toBe(trigger.attributes('aria-controls'))
    expect(wrapper.get('[role="option"][aria-selected="true"]').text()).toContain('Public')

    await wrapper.findAll('[role="option"]')[1]!.trigger('pointerdown')
    expect(wrapper.emitted('update:modelValue')).toEqual([['PRIVATE']])
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('supports Arrow, Home, End, Enter, Space, Escape and Tab', async () => {
    const wrapper = mountSelect()
    const trigger = wrapper.get('[role="combobox"]')

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    expect(trigger.attributes('aria-activedescendant')).toContain('-0')
    await trigger.trigger('keydown', { key: 'End' })
    expect(trigger.attributes('aria-activedescendant')).toContain('-2')
    await trigger.trigger('keydown', { key: 'Home' })
    expect(trigger.attributes('aria-activedescendant')).toContain('-0')
    await trigger.trigger('keydown', { key: 'ArrowUp' })
    expect(trigger.attributes('aria-activedescendant')).toContain('-2')
    await trigger.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update:modelValue')).toEqual([['UNLISTED']])

    await trigger.trigger('keydown', { key: ' ' })
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
    await trigger.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)

    await trigger.trigger('click')
    await trigger.trigger('keydown', { key: 'Tab' })
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  })

  it('closes on outside pointerdown and exposes error, supporting and disabled states', async () => {
    const wrapper = mountSelect({
      supporting: 'Choose who can read this',
      error: 'A choice is required',
      required: true
    })
    const trigger = wrapper.get('[role="combobox"]')

    expect(trigger.attributes('aria-invalid')).toBe('true')
    expect(trigger.attributes('aria-required')).toBe('true')
    const describedIds = trigger.attributes('aria-describedby')!.split(' ')
    expect(describedIds).toHaveLength(2)
    expect(wrapper.get('[role="alert"]').text()).toBe('A choice is required')

    await trigger.trigger('click')
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    await wrapper.setProps({ disabled: true })
    expect(trigger.attributes('disabled')).toBeDefined()
    await trigger.trigger('click')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  })

  it('registers viewport and outside handlers only while the select is open', async () => {
    const addDocument = vi.spyOn(document, 'addEventListener')
    const removeDocument = vi.spyOn(document, 'removeEventListener')
    const addWindow = vi.spyOn(window, 'addEventListener')
    const removeWindow = vi.spyOn(window, 'removeEventListener')
    const wrapper = mountSelect()
    expect(addDocument.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)
    expect(addWindow.mock.calls.filter(([type]) => ['resize', 'scroll'].includes(type))).toHaveLength(0)

    await wrapper.get('[role="combobox"]').trigger('click')
    expect(addDocument.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)
    const addResizeCall = addWindow.mock.calls.find(([type]) => String(type) === 'resize')
    const addScrollCall = addWindow.mock.calls.find(([type]) => String(type) === 'scroll')
    expect(addResizeCall?.[2]).toEqual({ passive: true })
    expect(addScrollCall?.[2]).toEqual({ capture: true, passive: true })

    await wrapper.get('[role="combobox"]').trigger('keydown', { key: 'Escape' })
    expect(removeDocument.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)
    const removeResizeCall = removeWindow.mock.calls.find(([type]) => String(type) === 'resize')
    const removeScrollCall = removeWindow.mock.calls.find(([type]) => String(type) === 'scroll')
    expect(removeResizeCall?.[2]).toEqual({ passive: true })
    expect(removeScrollCall?.[2]).toEqual({ capture: true, passive: true })
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('coalesces burst scroll and resize events to one placement measurement per animation frame', async () => {
    const scheduled = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextFrameId++
      scheduled.set(id, cb)
      return id
    })
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      scheduled.delete(id)
    })

    const wrapper = mountSelect()
    const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
    const rectSpy = vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 160, right: 320, bottom: 208, width: 220, height: 48, x: 100, y: 160, toJSON: () => ({})
    } as DOMRect)

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()
    rectSpy.mockClear()

    // Burst of scroll and resize events in a single frame
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('resize'))

    expect(rafSpy).toHaveBeenCalledTimes(1)
    expect(rectSpy).toHaveBeenCalledTimes(0)

    // Flush the animation frame
    const callbacks = Array.from(scheduled.values())
    scheduled.clear()
    callbacks.forEach(cb => cb(16))

    expect(rectSpy).toHaveBeenCalledTimes(1)

    // A subsequent event in the next frame schedules a new frame
    window.dispatchEvent(new Event('resize'))
    expect(rafSpy).toHaveBeenCalledTimes(2)
    expect(cancelSpy).toHaveBeenCalledTimes(0)

    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalledTimes(1)
    vi.restoreAllMocks()
  })

  it('ignores internal listbox scroll events while still repositioning on ancestor container scroll', async () => {
    const scheduled: FrameRequestCallback[] = []
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      scheduled.push(cb)
      return scheduled.length
    })

    const host = document.createElement('div')
    document.body.appendChild(host)
    const wrapper = mount(UMdSelect, {
      attachTo: host,
      props: {
        modelValue: 'PUBLIC',
        options,
        label: 'Visibility',
        testId: 'visibility-select'
      },
      global: { stubs: { UIcon } }
    })

    const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
    const rectSpy = vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 160, right: 320, bottom: 208, width: 220, height: 48, x: 100, y: 160, toJSON: () => ({})
    } as DOMRect)

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()
    rectSpy.mockClear()

    // Scrolling inside the listbox itself must be ignored
    const listboxEl = wrapper.get('[role="listbox"]').element as HTMLElement
    listboxEl.dispatchEvent(new Event('scroll'))
    expect(rafSpy).toHaveBeenCalledTimes(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)

    // Scrolling an ancestor overflow container must still schedule a placement update via capture phase
    host.dispatchEvent(new Event('scroll'))
    expect(rafSpy).toHaveBeenCalledTimes(1)
    scheduled.splice(0).forEach(cb => cb(16))
    expect(rectSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    host.remove()
    vi.restoreAllMocks()
  })

  it('cancels pending animation frames when closing or unmounting before the frame runs', async () => {
    const scheduled = new Map<number, FrameRequestCallback>()
    let nextFrameId = 10
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextFrameId++
      scheduled.set(id, cb)
      return id
    })
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      scheduled.delete(id)
    })

    const wrapper = mountSelect()
    const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
    const rectSpy = vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 160, right: 320, bottom: 208, width: 220, height: 48, x: 100, y: 160, toJSON: () => ({})
    } as DOMRect)

    // Close before frame runs
    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()
    rectSpy.mockClear()

    window.dispatchEvent(new Event('scroll'))
    expect(scheduled.size).toBe(1)

    await wrapper.get('[role="combobox"]').trigger('keydown', { key: 'Escape' })
    expect(cancelSpy).toHaveBeenCalledWith(10)
    expect(scheduled.size).toBe(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)

    // Reopen and unmount before frame runs
    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()
    rectSpy.mockClear()

    window.dispatchEvent(new Event('resize'))
    expect(scheduled.size).toBe(1)

    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalledWith(11)
    expect(scheduled.size).toBe(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)

    vi.restoreAllMocks()
  })

  it('skips redundant fixedPosition reactive writes when coordinates are unchanged and updates when moved', async () => {
    const scheduled: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      scheduled.push(cb)
      return scheduled.length
    })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })

    const wrapper = mountSelect({ menuPositioning: 'fixed' })
    const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
    let currentRect = {
      left: 100.2, top: 160.4, right: 320.2, bottom: 208.4, width: 220.1, height: 48, x: 100.2, y: 160.4, toJSON: () => ({})
    }
    vi.spyOn(triggerEl, 'getBoundingClientRect').mockImplementation(() => currentRect as DOMRect)

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()

    const listboxEl = document.body.querySelector('[role="listbox"]') as HTMLElement
    expect(listboxEl).toBeTruthy()
    expect(listboxEl.style.left).toBe('100px')
    expect(listboxEl.style.top).toBe('216px')

    // Sub-pixel change that rounds to the same coordinates should not rewrite styles
    const setPropertySpy = vi.spyOn(listboxEl.style, 'setProperty')
    currentRect = { ...currentRect, left: 100.4, bottom: 208.1 }
    window.dispatchEvent(new Event('scroll'))
    scheduled.splice(0).forEach(cb => cb(16))
    await wrapper.vm.$nextTick()
    expect(setPropertySpy).not.toHaveBeenCalled()

    // Meaningful coordinate change updates the fixed position
    currentRect = { ...currentRect, left: 140, bottom: 250, top: 202 }
    window.dispatchEvent(new Event('scroll'))
    scheduled.splice(0).forEach(cb => cb(32))
    await wrapper.vm.$nextTick()
    expect(listboxEl.style.left).toBe('140px')
    expect(listboxEl.style.top).toBe('258px')

    wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('falls back to synchronous placement updates when requestAnimationFrame is unavailable', async () => {
    const originalRaf = window.requestAnimationFrame
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: undefined
    })

    try {
      const wrapper = mountSelect()
      const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
      const rectSpy = vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
        left: 100, top: 160, right: 320, bottom: 208, width: 220, height: 48, x: 100, y: 160, toJSON: () => ({})
      } as DOMRect)

      await wrapper.get('[role="combobox"]').trigger('click')
      await wrapper.vm.$nextTick()
      rectSpy.mockClear()

      window.dispatchEvent(new Event('resize'))
      expect(rectSpy).toHaveBeenCalledTimes(1)

      wrapper.unmount()
    } finally {
      Object.defineProperty(window, 'requestAnimationFrame', {
        configurable: true,
        writable: true,
        value: originalRaf
      })
      vi.restoreAllMocks()
    }
  })

  it('accommodates 8 options without artificial 280px scrollbar truncation when viewport space permits', async () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
    const eightOptions = Array.from({ length: 8 }, (_, i) => ({
      value: `OPT_${i}`,
      label: `Option ${i + 1}`
    }))
    const wrapper = mountSelect({ options: eightOptions, modelValue: 'OPT_0' })
    const triggerEl = wrapper.get('[role="combobox"]').element as HTMLElement
    vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 160, right: 320, bottom: 208, width: 220, height: 48, x: 100, y: 160, toJSON: () => ({})
    } as DOMRect)

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.vm.$nextTick()
    const listbox = wrapper.get('[role="listbox"]').element as HTMLElement
    expect(Number.parseInt(listbox.style.maxHeight, 10)).toBeGreaterThanOrEqual(480)
    expect(listbox.style.overflowY).toBe('hidden')
    wrapper.unmount()
    vi.restoreAllMocks()
  })
})
