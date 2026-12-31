import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DocumentationMobileSheet from '../../../app/components/documentation/DocumentationMobileSheet.vue'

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

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

const sheet = () => document.querySelector<HTMLElement>('[data-testid="doc-sheet"]')

describe('DocumentationMobileSheet', () => {
  let wrapper: ReturnType<typeof mount> | null = null

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  it('scrolls the active entry into view, focuses the dialog panel, ignores IME Escape, closes on Escape, and restores trigger focus', async () => {
    const scrollIntoView = vi.fn()
    const Host = defineComponent({
      setup() {
        const open = ref(false)
        return () => h('div', [
          h('button', { id: 'sheet-trigger', onClick: () => { open.value = true } }, 'Open sheet'),
          h(DocumentationMobileSheet, {
            open: open.value,
            title: 'Documentation',
            closeLabel: 'Close documentation',
            testId: 'doc-sheet',
            onClose: () => { open.value = false }
          }, {
            default: () => h('nav', [
              h('a', { id: 'doc-link-1', href: '/docs/intro' }, 'Intro'),
              h('a', {
                'id': 'doc-link-active',
                'href': '/docs/current',
                'aria-current': 'page',
                'onVnodeMounted': (vnode) => {
                  const el = vnode.el as HTMLElement | null
                  if (el) {
                    el.scrollIntoView = scrollIntoView
                  }
                }
              }, 'Current')
            ])
          })
        ])
      }
    })

    wrapper = mount(Host, { attachTo: document.body, global })
    const trigger = document.getElementById('sheet-trigger') as HTMLButtonElement
    trigger.focus()

    await wrapper.get('#sheet-trigger').trigger('click')
    await nextTick()
    await nextTick()

    const dialog = sheet()
    expect(dialog).not.toBeNull()
    expect(dialog?.getAttribute('role')).toBe('dialog')
    expect(document.activeElement).toBe(dialog)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })

    // Escape during IME composition must not close the sheet.
    const composingEscape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })
    dialog!.dispatchEvent(composingEscape)
    await nextTick()
    expect(composingEscape.defaultPrevented).toBe(false)
    expect(sheet()).not.toBeNull()

    // Non-composing Escape closes the sheet and restores focus to the trigger.
    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    dialog!.dispatchEvent(escapeEvent)
    await nextTick()
    await nextTick()

    expect(escapeEvent.defaultPrevented).toBe(true)
    expect(sheet()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('cycles Tab and Shift+Tab across focusable controls inside the sheet', async () => {
    const Host = defineComponent({
      setup() {
        const open = ref(true)
        return () => h(DocumentationMobileSheet, {
          open: open.value,
          title: 'Documentation',
          closeLabel: 'Close documentation',
          testId: 'doc-sheet',
          onClose: () => { open.value = false }
        }, {
          default: () => h('nav', [
            h('a', { id: 'doc-first-link', href: '/docs/first' }, 'First'),
            h('button', { id: 'doc-disabled-btn', disabled: true }, 'Disabled'),
            h('a', { id: 'doc-last-link', href: '/docs/last' }, 'Last')
          ])
        })
      }
    })

    wrapper = mount(Host, { attachTo: document.body, global })
    await nextTick()
    await nextTick()

    const dialog = sheet()!
    const closeBtn = dialog.querySelector<HTMLButtonElement>('button[aria-label="Close documentation"]')!
    const lastLink = dialog.querySelector<HTMLAnchorElement>('#doc-last-link')!
    markVisible([...dialog.querySelectorAll('*')])

    // Tab from the dialog panel moves to the first focusable control (close IconButton).
    dialog.focus()
    const tabFromPanel = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    dialog.dispatchEvent(tabFromPanel)
    expect(tabFromPanel.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(closeBtn)

    // Shift+Tab from the first control wraps to the last focusable link.
    const shiftTabFromFirst = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    dialog.dispatchEvent(shiftTabFromFirst)
    expect(shiftTabFromFirst.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(lastLink)

    // Tab from the last control wraps back to the first control.
    const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    dialog.dispatchEvent(tabFromLast)
    expect(tabFromLast.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(closeBtn)
  })
})
