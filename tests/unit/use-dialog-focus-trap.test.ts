import { mount } from '@vue/test-utils'
import { defineAsyncComponent, defineComponent, h, nextTick, ref, Suspense, Teleport } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useDialogFocusTrap } from '../../app/composables/ui/useDialogFocusTrap'

function markVisible(elements: Element[]) {
  const rect = {
    x: 0,
    y: 0,
    width: 100,
    height: 32,
    top: 0,
    right: 100,
    bottom: 32,
    left: 0,
    toJSON: () => ({})
  } as DOMRect
  const rectList = Object.assign([rect], {
    item: (index: number) => (index === 0 ? rect : null)
  }) as unknown as DOMRectList

  for (const el of elements) {
    Object.defineProperty(el, 'getClientRects', {
      configurable: true,
      value: () => rectList
    })
  }
}

describe('useDialogFocusTrap', () => {
  it('moves initial focus into the container on open and restores trigger focus on Escape', async () => {
    const onOpen = vi.fn<() => void>()
    const Host = defineComponent({
      setup() {
        const open = ref(false)
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          onOpen,
          onClose: () => { open.value = false }
        })
        return () => h('div', [
          h('button', { id: 'trigger', onClick: () => { open.value = true } }, 'Open'),
          open.value
            ? h('div', {
                id: 'dialog',
                ref: container,
                tabindex: '-1',
                role: 'dialog',
                onKeydown: handleKeydown
              }, [
                h('button', { id: 'action' }, 'Action')
              ])
            : null
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      const trigger = document.getElementById('trigger') as HTMLButtonElement
      trigger.focus()
      await wrapper.get('#trigger').trigger('click')
      await nextTick()
      await nextTick()

      const dialog = document.getElementById('dialog') as HTMLElement
      expect(onOpen).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(dialog)

      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      dialog.dispatchEvent(escapeEvent)
      await nextTick()
      await nextTick()

      expect(escapeEvent.defaultPrevented).toBe(true)
      expect(document.getElementById('dialog')).toBeNull()
      expect(document.activeElement).toBe(trigger)
    } finally {
      wrapper.unmount()
    }
  })

  it('traps Tab and Shift+Tab across native controls and Material Web hosts while skipping disabled and inert controls', async () => {
    const Host = defineComponent({
      setup() {
        const open = ref(true)
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          onClose: () => { open.value = false }
        })
        return () => h('div', {
          id: 'dialog',
          ref: container,
          tabindex: '-1',
          onKeydown: handleKeydown
        }, [
          h('md-icon-button', { 'id': 'first-md', 'aria-label': 'Close' }),
          h('button', { id: 'disabled-btn', disabled: true }, 'Disabled'),
          h('div', { inert: true }, [h('button', { id: 'inert-btn' }, 'Inert')]),
          h('a', { id: 'mid-link', href: '/explore' }, 'Explore'),
          h('md-filled-button', { id: 'last-md' }, 'Submit')
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      await nextTick()
      await nextTick()

      const dialog = document.getElementById('dialog') as HTMLElement
      const firstMd = document.getElementById('first-md') as HTMLElement
      const midLink = document.getElementById('mid-link') as HTMLElement
      const lastMd = document.getElementById('last-md') as HTMLElement

      // Simulate browser visibility rects and Material Web focus delegation.
      markVisible([...dialog.querySelectorAll('*')])
      const firstFocus = vi.spyOn(firstMd, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: firstMd })
      })
      const lastFocus = vi.spyOn(lastMd, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: lastMd })
      })

      // From dialog container, Tab moves to the first Material Web host.
      dialog.focus()
      Object.defineProperty(document, 'activeElement', { configurable: true, value: dialog })
      const tabFromContainer = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabFromContainer)
      expect(tabFromContainer.defaultPrevented).toBe(true)
      expect(firstFocus).toHaveBeenCalledTimes(1)

      // Shift+Tab from first wraps to last Material Web host.
      const shiftTabFromFirst = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
      dialog.dispatchEvent(shiftTabFromFirst)
      expect(shiftTabFromFirst.defaultPrevented).toBe(true)
      expect(lastFocus).toHaveBeenCalledTimes(1)

      // Tab from last wraps back to first Material Web host.
      const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabFromLast)
      expect(tabFromLast.defaultPrevented).toBe(true)
      expect(firstFocus).toHaveBeenCalledTimes(2)

      // Tab from middle element is not intercepted so browser advances naturally.
      Object.defineProperty(document, 'activeElement', { configurable: true, value: midLink })
      const tabFromMid = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabFromMid)
      expect(tabFromMid.defaultPrevented).toBe(false)

      // Restore activeElement descriptor before unmount.
      delete (document as unknown as Record<string, unknown>).activeElement
    } finally {
      wrapper.unmount()
    }
  })

  it('keeps focus on the container when no focusable descendants exist', async () => {
    const Host = defineComponent({
      setup() {
        const open = ref(true)
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          onClose: () => { open.value = false }
        })
        return () => h('div', {
          id: 'empty-dialog',
          ref: container,
          tabindex: '-1',
          onKeydown: handleKeydown
        }, [h('p', 'No controls here')])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      await nextTick()
      await nextTick()
      const dialog = document.getElementById('empty-dialog') as HTMLElement
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      dialog.dispatchEvent(tabEvent)
      expect(tabEvent.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(dialog)
    } finally {
      wrapper.unmount()
    }
  })

  it('ignores keydown events while closed and respects shouldRestoreFocus guard on close', async () => {
    const onClose = vi.fn<() => void>()
    const allowRestore = ref(false)
    const open = ref(false)

    const Host = defineComponent({
      setup() {
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          onClose,
          shouldRestoreFocus: () => allowRestore.value
        })
        return () => h('div', [
          h('button', { id: 'opener', onClick: () => { open.value = true } }, 'Open'),
          h('button', { id: 'next-dialog-target' }, 'Next'),
          h('div', {
            id: 'mounted-drawer',
            ref: container,
            tabindex: '-1',
            onKeydown: handleKeydown
          }, [h('button', { id: 'drawer-item' }, 'Item')])
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      const opener = document.getElementById('opener') as HTMLButtonElement
      const drawer = document.getElementById('mounted-drawer') as HTMLElement

      // Closed mounted drawer ignores Escape.
      drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      expect(onClose).not.toHaveBeenCalled()

      // Open from opener, then close with shouldRestoreFocus() === false.
      opener.focus()
      open.value = true
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(drawer)

      open.value = false
      await nextTick()
      await nextTick()
      expect(document.activeElement).not.toBe(opener)
    } finally {
      wrapper.unmount()
    }
  })

  it('supports initialFocus, fallbackFocus, trapTab: false, onEscape precedence, and IME isComposing guard', async () => {
    const onClose = vi.fn<() => void>()
    const onEscape = vi.fn<() => void>()
    const open = ref(false)

    const Host = defineComponent({
      setup() {
        const container = ref<HTMLElement | null>(null)
        const input = ref<HTMLInputElement | null>(null)
        const fallbackBtn = ref<HTMLButtonElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          initialFocus: input,
          fallbackFocus: fallbackBtn,
          trapTab: false,
          onClose,
          onEscape
        })
        return () => h('div', [
          h('button', { id: 'fallback-opener', ref: fallbackBtn }, 'Open'),
          h('button', { id: 'external-target' }, 'External'),
          open.value
            ? h('div', {
                id: 'popover',
                ref: container,
                tabindex: '-1',
                onKeydown: handleKeydown
              }, [
                h('input', { id: 'popover-input', ref: input }),
                h('button', { id: 'popover-close' }, 'Close')
              ])
            : null
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      const fallbackOpener = document.getElementById('fallback-opener') as HTMLButtonElement
      const externalTarget = document.getElementById('external-target') as HTMLButtonElement
      document.body.focus()

      open.value = true
      await nextTick()
      await nextTick()

      const popover = document.getElementById('popover') as HTMLElement
      const input = document.getElementById('popover-input') as HTMLInputElement
      expect(document.activeElement).toBe(input)

      // trapTab: false lets Tab propagate naturally without preventDefault.
      markVisible([...popover.querySelectorAll('*')])
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      input.dispatchEvent(tabEvent)
      expect(tabEvent.defaultPrevented).toBe(false)

      // IME composition Escape is ignored.
      const composingEscape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })
      input.dispatchEvent(composingEscape)
      expect(composingEscape.defaultPrevented).toBe(false)
      expect(onEscape).not.toHaveBeenCalled()

      // Non-composing Escape invokes onEscape override instead of onClose.
      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      input.dispatchEvent(escapeEvent)
      expect(escapeEvent.defaultPrevented).toBe(true)
      expect(onEscape).toHaveBeenCalledTimes(1)
      expect(onClose).not.toHaveBeenCalled()

      // Closing while focus is inside restores to fallbackFocus.
      open.value = false
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(fallbackOpener)

      // Re-open, move focus intentionally outside, and close: focus must NOT be stolen back.
      open.value = true
      await nextTick()
      await nextTick()
      externalTarget.focus()
      open.value = false
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(externalTarget)
    } finally {
      wrapper.unmount()
    }
  })

  it('respects closeOnEscape: false and restoreFocus: false', async () => {
    const onClose = vi.fn<() => void>()
    const open = ref(false)

    const Host = defineComponent({
      setup() {
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open,
          container,
          closeOnEscape: false,
          restoreFocus: false,
          onClose
        })
        return () => h('div', [
          h('button', { id: 'no-restore-opener' }, 'Open'),
          open.value
            ? h('div', {
                id: 'no-esc-dialog',
                ref: container,
                tabindex: '-1',
                onKeydown: handleKeydown
              }, [h('button', { id: 'inner' }, 'Inner')])
            : null
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body })
    try {
      const opener = document.getElementById('no-restore-opener') as HTMLButtonElement
      opener.focus()
      open.value = true
      await nextTick()
      await nextTick()

      const dialog = document.getElementById('no-esc-dialog') as HTMLElement
      const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      dialog.dispatchEvent(escEvent)
      expect(escEvent.defaultPrevented).toBe(false)
      expect(onClose).not.toHaveBeenCalled()

      open.value = false
      await nextTick()
      await nextTick()
      expect(document.activeElement).not.toBe(opener)
    } finally {
      wrapper.unmount()
    }
  })

  it('focuses the container when mounted asynchronously with open=true inside Suspense and Teleport', async () => {
    let resolveDialog!: (component: ReturnType<typeof defineComponent>) => void
    const AsyncDialog = defineAsyncComponent(() => new Promise<ReturnType<typeof defineComponent>>((resolve) => {
      resolveDialog = resolve
    }))

    const InnerDialog = defineComponent({
      props: { open: { type: Boolean, required: true } },
      emits: ['close'],
      setup(props, { emit }) {
        const container = ref<HTMLElement | null>(null)
        const { handleKeydown } = useDialogFocusTrap({
          open: () => props.open,
          container,
          onClose: () => emit('close')
        })
        return () => h(Teleport, { to: '#teleports' }, [
          props.open
            ? h('div', {
                id: 'async-suspense-dialog',
                ref: container,
                tabindex: '-1',
                role: 'dialog',
                onKeydown: handleKeydown
              }, [h('button', { id: 'async-inner' }, 'OK')])
            : null
        ])
      }
    })

    const Page = defineComponent({
      setup() {
        const open = ref(false)
        const mounted = ref(false)
        return () => h('div', [
          h('button', {
            id: 'async-opener',
            onClick: () => {
              mounted.value = true
              open.value = true
            }
          }, 'Open'),
          mounted.value
            ? h(AsyncDialog, {
                open: open.value,
                onClose: () => { open.value = false }
              })
            : null
        ])
      }
    })

    const Root = defineComponent({
      render: () => h(Suspense, null, { default: () => h(Page) })
    })

    const wrapper = mount(Root, { attachTo: document.body })
    try {
      await nextTick()
      const opener = document.getElementById('async-opener') as HTMLButtonElement
      opener.focus()
      await wrapper.get('#async-opener').trigger('click')
      resolveDialog(InnerDialog)
      await vi.dynamicImportSettled()
      await nextTick()
      await nextTick()

      const dialog = document.getElementById('async-suspense-dialog') as HTMLElement
      expect(dialog).not.toBeNull()
      expect(document.activeElement).toBe(dialog)

      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()
      expect(document.getElementById('async-suspense-dialog')).toBeNull()
      expect(document.activeElement).toBe(opener)
    } finally {
      wrapper.unmount()
    }
  })
})
