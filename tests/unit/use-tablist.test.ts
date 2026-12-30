import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { createTablistIds, sanitizeTablistSegment, useTablist, type TablistOrientation } from '../../app/composables/ui/useTablist'
import UiTabs from '../../app/components/ui/UiTabs.vue'

describe('useTablist', () => {
  it('sanitizes segments and generates deterministic tab and panel IDs', () => {
    expect(sanitizeTablistSegment('  foo/bar:baz  ')).toBe('foo-bar-baz')
    expect(sanitizeTablistSegment('***')).toBe('item')
    expect(createTablistIds('dev tabs', 'oauth:apps')).toEqual({
      tabId: 'dev-tabs-tab-oauth-apps',
      panelId: 'dev-tabs-panel-oauth-apps'
    })
  })

  it('supports horizontal ArrowRight, ArrowLeft, Home, End with wrap-around and roving tabindex', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['a', 'b', 'c'] as const
        const active = ref<'a' | 'b' | 'c'>('a')
        const tablist = useTablist({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key },
          idPrefix: 'demo'
        })
        return { keys, active, ...tablist }
      },
      template: `
        <div>
          <div ref="tablistRef" v-bind="tablistAttrs" aria-label="Demo tabs" @keydown="onKeydown">
            <button v-for="k in keys" :key="k" type="button" v-bind="tabAttrs(k)" @click="active = k">{{ k }}</button>
          </div>
          <div v-bind="panelAttrs()">Panel {{ active }}</div>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const tabs = () => wrapper.findAll('[role="tab"]')

    expect(tabs()[0]!.attributes('tabindex')).toBe('0')
    expect(tabs()[1]!.attributes('tabindex')).toBe('-1')
    expect(tabs()[2]!.attributes('tabindex')).toBe('-1')
    expect(tabs()[0]!.attributes('aria-selected')).toBe('true')
    expect(tabs()[0]!.attributes('aria-controls')).toBe('demo-panel-a')
    expect(wrapper.get('[role="tabpanel"]').attributes('id')).toBe('demo-panel-a')
    expect(wrapper.get('[role="tabpanel"]').attributes('aria-labelledby')).toBe('demo-tab-a')

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(tabs()[1]!.attributes('aria-selected')).toBe('true')
    expect(tabs()[1]!.attributes('tabindex')).toBe('0')
    expect(tabs()[0]!.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(tabs()[1]!.element)

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'End' })
    await nextTick()
    expect(tabs()[2]!.attributes('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tabs()[2]!.element)

    // Wrap around from last to first
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(tabs()[0]!.attributes('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tabs()[0]!.element)

    // Wrap around from first to last
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(tabs()[2]!.attributes('aria-selected')).toBe('true')

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(tabs()[0]!.attributes('aria-selected')).toBe('true')

    // Ignore modifier shortcuts (e.g. Alt+ArrowRight)
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight', altKey: true })
    await nextTick()
    expect(tabs()[0]!.attributes('aria-selected')).toBe('true')

    wrapper.unmount()
  })

  it('reverses ArrowLeft and ArrowRight in RTL containers', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['first', 'second', 'third'] as const
        const active = ref<'first' | 'second' | 'third'>('first')
        const tablist = useTablist({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key }
        })
        return { keys, active, ...tablist }
      },
      template: `
        <div ref="tablistRef" dir="rtl" v-bind="tablistAttrs" aria-label="RTL tabs" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="tabAttrs(k)">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    // In RTL, ArrowLeft advances forward (first -> second)
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')[1]!.attributes('aria-selected')).toBe('true')

    // ArrowRight moves backward (second -> first)
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')[0]!.attributes('aria-selected')).toBe('true')

    wrapper.unmount()
  })

  it('supports vertical and grid orientations (ArrowUp/ArrowDown) and restores focus across tag swaps', async () => {
    const orientation = ref<TablistOrientation>('grid')
    const Harness = defineComponent({
      setup() {
        const keys = [0, 1, 2, 3]
        const active = ref(0)
        const tablist = useTablist({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key },
          orientation
        })
        return { keys, active, ...tablist }
      },
      template: `
        <div ref="tablistRef" v-bind="tablistAttrs" aria-label="Grid tabs" @keydown="onKeydown">
          <component
            :is="k === active ? 'md-filled-tonal-button' : 'md-text-button'"
            v-for="k in keys"
            :key="k"
            type="button"
            v-bind="tabAttrs(k)"
          >
            {{ k }}
          </component>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const tabEls = wrapper.findAll('[role="tab"]')

    // Simulate a 2-column grid layout via offsetTop
    Object.defineProperty(tabEls[0]!.element, 'offsetTop', { value: 0, configurable: true })
    Object.defineProperty(tabEls[1]!.element, 'offsetTop', { value: 0, configurable: true })
    Object.defineProperty(tabEls[2]!.element, 'offsetTop', { value: 44, configurable: true })
    Object.defineProperty(tabEls[3]!.element, 'offsetTop', { value: 44, configurable: true })

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const updatedTabs = wrapper.findAll('[role="tab"]')
    expect(updatedTabs[2]!.attributes('aria-selected')).toBe('true')
    expect(updatedTabs[2]!.element.tagName.toLowerCase()).toBe('md-filled-tonal-button')
    expect(document.activeElement).toBe(updatedTabs[2]!.element)

    // Switch to vertical orientation
    orientation.value = 'vertical'
    await nextTick()
    expect(wrapper.get('[role="tablist"]').attributes('aria-orientation')).toBe('vertical')

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')[1]!.attributes('aria-selected')).toBe('true')

    wrapper.unmount()
  })

  it('omits aria-controls for unmounted lazy panels and skips disabled tabs', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['one', 'two', 'three'] as const
        const active = ref<'one' | 'two' | 'three'>('one')
        const mounted = ref<Record<string, boolean>>({ one: true, two: false, three: false })
        const tablist = useTablist({
          keys,
          activeKey: active,
          onSelect: (key) => {
            mounted.value[key] = true
            active.value = key
          },
          idPrefix: 'lazy',
          isPanelMounted: key => Boolean(mounted.value[key]),
          isDisabled: key => key === 'two'
        })
        return { keys, active, ...tablist }
      },
      template: `
        <div ref="tablistRef" v-bind="tablistAttrs" aria-label="Lazy tabs" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="tabAttrs(k)">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness)
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs[0]!.attributes('aria-controls')).toBe('lazy-panel-one')
    expect(tabs[1]!.attributes('aria-controls')).toBeUndefined()
    expect(tabs[2]!.attributes('aria-controls')).toBeUndefined()

    // ArrowRight skips disabled tab 'two' and activates 'three'
    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')[2]!.attributes('aria-selected')).toBe('true')
    expect(wrapper.findAll('[role="tab"]')[2]!.attributes('aria-controls')).toBe('lazy-panel-three')
  })

  it('renders UiTabs wrapper with keyboard navigation and roving tabindex', async () => {
    const wrapper = mount(UiTabs, {
      props: {
        label: 'Settings sections',
        modelValue: 'general',
        idPrefix: 'settings',
        items: [
          { key: 'general', label: 'General' },
          { key: 'security', label: 'Security' }
        ]
      },
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<span />' }
        }
      }
    })

    const tablist = wrapper.get('[role="tablist"]')
    expect(tablist.attributes('aria-label')).toBe('Settings sections')
    expect(wrapper.findAll('[role="tab"]')[0]!.attributes('tabindex')).toBe('0')
    expect(wrapper.findAll('[role="tab"]')[1]!.attributes('tabindex')).toBe('-1')

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('update:modelValue')).toEqual([['security']])
  })
})
