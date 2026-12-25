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
    expect(addWindow.mock.calls.filter(([type]) => ['resize', 'scroll'].includes(type))).toHaveLength(2)
    await wrapper.get('[role="combobox"]').trigger('keydown', { key: 'Escape' })
    expect(removeDocument.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)
    expect(removeWindow.mock.calls.filter(([type]) => ['resize', 'scroll'].includes(type))).toHaveLength(2)
    wrapper.unmount()
    vi.restoreAllMocks()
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
