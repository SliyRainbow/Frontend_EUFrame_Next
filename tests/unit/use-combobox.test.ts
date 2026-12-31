import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { sanitizeComboboxSegment, useCombobox } from '../../app/composables/ui/useCombobox'

describe('useCombobox', () => {
  it('sanitizes segments and generates unique selector-safe IDs without colons across instances', () => {
    expect(sanitizeComboboxSegment('  search/box:main  ')).toBe('search-box-main')
    expect(sanitizeComboboxSegment('***')).toBe('item')

    const Harness = defineComponent({
      setup() {
        const first = useCombobox({ isOpen: true, itemCount: 2, idPrefix: 'search' })
        const second = useCombobox({ isOpen: true, itemCount: 2, idPrefix: 'search' })
        return { first, second }
      },
      template: `
        <div>
          <ul data-testid="first" v-bind="first.listboxAttrs.value">
            <li v-bind="first.optionAttrs(0)">A</li>
          </ul>
          <ul data-testid="second" v-bind="second.listboxAttrs.value">
            <li v-bind="second.optionAttrs(0)">B</li>
          </ul>
        </div>
      `
    })

    const wrapper = mount(Harness)
    const firstList = wrapper.get('[data-testid="first"]')
    const secondList = wrapper.get('[data-testid="second"]')
    const firstId = firstList.attributes('id')!
    const secondId = secondList.attributes('id')!

    expect(firstId).toMatch(/^search-[a-zA-Z0-9_-]+-listbox$/)
    expect(secondId).toMatch(/^search-[a-zA-Z0-9_-]+-listbox$/)
    expect(firstId).not.toContain(':')
    expect(secondId).not.toContain(':')
    expect(firstId).not.toBe(secondId)
    expect(firstList.get('li').attributes('id')).not.toBe(secondList.get('li').attributes('id'))
  })

  it('toggles aria-expanded, omits aria-controls when closed, and syncs aria-activedescendant with option IDs', async () => {
    const open = ref(false)
    const items = ref(['Alpha', 'Beta', 'Gamma'])

    const Harness = defineComponent({
      setup() {
        const combobox = useCombobox({
          isOpen: open,
          itemCount: () => items.value.length,
          idPrefix: 'demo'
        })
        return {
          open,
          items,
          activeIndex: combobox.activeIndex,
          activeOptionId: combobox.activeOptionId,
          inputAttrs: combobox.inputAttrs,
          listboxAttrs: combobox.listboxAttrs,
          optionAttrs: combobox.optionAttrs,
          groupAttrs: combobox.groupAttrs,
          groupLabelId: combobox.groupLabelId,
          moveActive: combobox.moveActive,
          resetActive: combobox.resetActive
        }
      },
      template: `
        <div>
          <input data-testid="input" v-bind="inputAttrs">
          <div v-if="open" data-testid="listbox" v-bind="listboxAttrs">
            <section data-testid="group" v-bind="groupAttrs('primary')">
              <div :id="groupLabelId('primary')" data-testid="group-label">Primary</div>
              <ul role="none">
                <li v-for="(label, idx) in items" :key="label" :data-testid="'opt-' + idx" v-bind="optionAttrs(idx)">
                  {{ label }}
                </li>
              </ul>
            </section>
          </div>
        </div>
      `
    })

    const wrapper = mount(Harness)
    const input = wrapper.get('[data-testid="input"]')

    // Closed state: aria-expanded="false", no aria-controls, no aria-activedescendant.
    expect(input.attributes('role')).toBe('combobox')
    expect(input.attributes('aria-autocomplete')).toBe('list')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeUndefined()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Open with activeIndex = -1: aria-expanded="true", aria-controls matches listbox ID, no aria-activedescendant.
    open.value = true
    await nextTick()
    const listbox = wrapper.get('[data-testid="listbox"]')
    expect(listbox.attributes('role')).toBe('listbox')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Group ARIA linkage.
    const group = wrapper.get('[data-testid="group"]')
    const groupLabel = wrapper.get('[data-testid="group-label"]')
    expect(group.attributes('role')).toBe('group')
    expect(group.attributes('aria-labelledby')).toBe(groupLabel.attributes('id'))

    // Move forward: -1 -> 0 -> 1 -> 2 -> 0 (wraparound).
    const vm = wrapper.vm as unknown as {
      moveActive: (delta: number) => number
      resetActive: (index?: number) => void
    }
    expect(vm.moveActive(1)).toBe(0)
    await nextTick()
    const opt0 = wrapper.get('[data-testid="opt-0"]')
    const opt1 = wrapper.get('[data-testid="opt-1"]')
    const opt2 = wrapper.get('[data-testid="opt-2"]')
    expect(opt0.attributes('role')).toBe('option')
    expect(opt0.attributes('aria-selected')).toBe('true')
    expect(opt1.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))

    expect(vm.moveActive(1)).toBe(1)
    expect(vm.moveActive(1)).toBe(2)
    await nextTick()
    expect(opt2.attributes('aria-selected')).toBe('true')
    expect(input.attributes('aria-activedescendant')).toBe(opt2.attributes('id'))

    // Wraparound forward: 2 -> 0.
    expect(vm.moveActive(1)).toBe(0)
    await nextTick()
    expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))

    // Wraparound backward: 0 -> 2.
    expect(vm.moveActive(-1)).toBe(2)
    await nextTick()
    expect(input.attributes('aria-activedescendant')).toBe(opt2.attributes('id'))

    // Out-of-bounds activeIndex when list shrinks omits aria-activedescendant.
    items.value = ['Only']
    await nextTick()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Empty list: moveActive returns -1 and does not set aria-activedescendant.
    items.value = []
    await nextTick()
    expect(vm.moveActive(1)).toBe(-1)
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Closing omits both aria-controls and aria-activedescendant even if activeIndex >= 0.
    items.value = ['Alpha', 'Beta']
    vm.resetActive(0)
    await nextTick()
    expect(input.attributes('aria-activedescendant')).toBe(wrapper.get('[data-testid="opt-0"]').attributes('id'))

    open.value = false
    await nextTick()
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeUndefined()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })

  it('wraps to the last item when moving backward from initial -1 index', () => {
    const Harness = defineComponent({
      setup() {
        return useCombobox({ isOpen: true, itemCount: 4 })
      },
      template: '<div />'
    })
    const wrapper = mount(Harness)
    const vm = wrapper.vm as unknown as {
      activeIndex: number
      moveActive: (delta: number) => number
    }
    expect(vm.activeIndex).toBe(-1)
    expect(vm.moveActive(-1)).toBe(3)
    expect(vm.activeIndex).toBe(3)
  })

  it('supports optional controlsId for alternate discovery panels and omits aria-activedescendant while non-listbox panel is active', async () => {
    const open = ref(false)
    const mode = ref<'discovery' | 'listbox'>('discovery')
    const items = ref(['Alpha', 'Beta'])

    const Harness = defineComponent({
      setup() {
        const combobox = useCombobox({
          isOpen: open,
          itemCount: () => (mode.value === 'listbox' ? items.value.length : 0),
          idPrefix: 'search',
          controlsId: () => (mode.value === 'discovery' ? 'search-discovery-panel' : undefined)
        })
        return { open, mode, ...combobox }
      },
      template: `
        <div>
          <input data-testid="input" v-bind="inputAttrs">
          <div v-if="open && mode === 'discovery'" id="search-discovery-panel" data-testid="discovery" />
          <ul v-else-if="open" data-testid="listbox" v-bind="listboxAttrs">
            <li data-testid="opt-0" v-bind="optionAttrs(0)">Alpha</li>
          </ul>
        </div>
      `
    })

    const wrapper = mount(Harness)
    const input = wrapper.get('[data-testid="input"]')

    // Closed: aria-expanded="false", no aria-controls
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeUndefined()

    // Discovery panel open: aria-expanded="true", aria-controls points to discovery panel, no aria-activedescendant
    open.value = true
    await nextTick()
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(input.attributes('aria-controls')).toBe('search-discovery-panel')
    expect(wrapper.find('#search-discovery-panel').exists()).toBe(true)
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Switching to listbox mode points aria-controls back to listboxId and enables aria-activedescendant
    mode.value = 'listbox'
    await nextTick()
    const listbox = wrapper.get('[data-testid="listbox"]')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    ;(wrapper.vm as unknown as { setActiveIndex: (index: number) => void }).setActiveIndex(0)
    await nextTick()
    expect(input.attributes('aria-activedescendant')).toBe(wrapper.get('[data-testid="opt-0"]').attributes('id'))

    // Switching back to discovery omits aria-activedescendant even if activeIndex was 0
    mode.value = 'discovery'
    await nextTick()
    expect(input.attributes('aria-controls')).toBe('search-discovery-panel')
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })
})
