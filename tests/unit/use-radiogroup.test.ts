import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import {
  createRadiogroupOptionId,
  sanitizeRadiogroupSegment,
  useRadiogroup
} from '../../app/composables/ui/useRadiogroup'

describe('useRadiogroup', () => {
  it('sanitizes segments and generates deterministic option IDs', () => {
    expect(sanitizeRadiogroupSegment('  foo/bar:baz  ')).toBe('foo-bar-baz')
    expect(sanitizeRadiogroupSegment('***')).toBe('item')
    expect(createRadiogroupOptionId('poll kind', 'single:choice')).toBe('poll-kind-radio-single-choice')
  })

  it('supports ArrowRight, ArrowDown, ArrowLeft, ArrowUp, Home, End with wrap-around, roving tabindex, and DOM focus', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['a', 'b', 'c'] as const
        const active = ref<'a' | 'b' | 'c'>('a')
        const radiogroup = useRadiogroup({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key },
          idPrefix: 'demo'
        })
        return { keys, active, ...radiogroup }
      },
      template: `
        <div ref="radiogroupRef" v-bind="radiogroupAttrs" aria-label="Demo options" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="optionAttrs(k)" @click="active = k">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const radios = () => wrapper.findAll('[role="radio"]')

    expect(radios()[0]!.attributes('id')).toBe('demo-radio-a')
    expect(radios()[0]!.attributes('tabindex')).toBe('0')
    expect(radios()[1]!.attributes('tabindex')).toBe('-1')
    expect(radios()[2]!.attributes('tabindex')).toBe('-1')
    expect(radios()[0]!.attributes('aria-checked')).toBe('true')
    expect(radios()[1]!.attributes('aria-checked')).toBe('false')

    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(radios()[1]!.attributes('aria-checked')).toBe('true')
    expect(radios()[1]!.attributes('tabindex')).toBe('0')
    expect(radios()[0]!.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(radios()[1]!.element)

    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[2]!.element)

    // Wrap around from last to first
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(radios()[0]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[0]!.element)

    // Wrap around from first to last with ArrowUp
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[2]!.element)

    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(radios()[1]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[1]!.element)

    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(radios()[0]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[0]!.element)

    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'End' })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[2]!.element)

    // Ignore modifier shortcuts (Alt, Ctrl, Meta)
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowLeft', altKey: true })
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowLeft', ctrlKey: true })
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowLeft', metaKey: true })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')

    wrapper.unmount()
  })

  it('clamps at boundaries when wrap is false and supports invertVertical', async () => {
    const selected: number[] = []
    const Harness = defineComponent({
      setup() {
        const keys = [1, 2, 3] as const
        const active = ref<number>(1)
        const radiogroup = useRadiogroup<number>({
          keys,
          activeKey: active,
          wrap: false,
          invertVertical: true,
          onSelect: (key) => {
            selected.push(key)
            active.value = key
          }
        })
        return { keys, active, ...radiogroup }
      },
      template: `
        <div ref="radiogroupRef" v-bind="radiogroupAttrs" aria-label="Rating" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="optionAttrs(k)">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const group = wrapper.get('[role="radiogroup"]')
    const radios = () => wrapper.findAll('[role="radio"]')

    // Clamped at lower bound
    await group.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(radios()[0]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[0]!.element)

    // ArrowUp increments when invertVertical is true
    await group.trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(radios()[1]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[1]!.element)

    await group.trigger('keydown', { key: 'End' })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[2]!.element)

    // Clamped at upper bound
    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(radios()[2]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[2]!.element)

    // ArrowDown decrements when invertVertical is true
    await group.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(radios()[1]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[1]!.element)

    expect(selected).toEqual([1, 2, 3, 3, 2])
    wrapper.unmount()
  })

  it('reverses ArrowLeft and ArrowRight in RTL containers', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['first', 'second', 'third'] as const
        const active = ref<'first' | 'second' | 'third'>('first')
        const radiogroup = useRadiogroup({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key }
        })
        return { keys, active, ...radiogroup }
      },
      template: `
        <div ref="radiogroupRef" dir="rtl" v-bind="radiogroupAttrs" aria-label="RTL radios" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="optionAttrs(k)">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const group = wrapper.get('[role="radiogroup"]')

    // In RTL, ArrowLeft advances forward (first -> second)
    await group.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(wrapper.findAll('[role="radio"]')[1]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(wrapper.findAll('[role="radio"]')[1]!.element)

    // ArrowRight moves backward (second -> first)
    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(wrapper.findAll('[role="radio"]')[0]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(wrapper.findAll('[role="radio"]')[0]!.element)

    wrapper.unmount()
  })

  it('falls back to tabindex=0 on first enabled option when unchecked and skips disabled options', async () => {
    const Harness = defineComponent({
      setup() {
        const keys = ['one', 'two', 'three', 'four'] as const
        const active = ref<'one' | 'two' | 'three' | 'four' | null>(null)
        const radiogroup = useRadiogroup({
          keys,
          activeKey: active,
          onSelect: (key) => { active.value = key },
          isDisabled: key => key === 'one' || key === 'three'
        })
        return { keys, active, ...radiogroup }
      },
      template: `
        <div ref="radiogroupRef" v-bind="radiogroupAttrs" aria-label="Disabled radios" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="optionAttrs(k)" :disabled="k === 'one' || k === 'three'">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const radios = () => wrapper.findAll('[role="radio"]')

    // Unchecked + 'one' disabled -> 'two' gets tabindex="0"
    expect(radios()[0]!.attributes('tabindex')).toBe('-1')
    expect(radios()[1]!.attributes('tabindex')).toBe('0')
    expect(radios()[2]!.attributes('tabindex')).toBe('-1')
    expect(radios()[3]!.attributes('tabindex')).toBe('-1')

    // ArrowRight from first enabled ('two') skips disabled 'three' and lands on 'four'
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(radios()[3]!.attributes('aria-checked')).toBe('true')
    expect(radios()[3]!.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(radios()[3]!.element)

    // Home jumps to first enabled option ('two'), skipping disabled 'one'
    await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(radios()[1]!.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios()[1]!.element)

    wrapper.unmount()
  })

  it('ignores defaultPrevented keyboard events', async () => {
    const onSelect = vi.fn<(key: string) => void>()
    const Harness = defineComponent({
      setup() {
        const keys = ['a', 'b'] as const
        const active = ref<'a' | 'b'>('a')
        const radiogroup = useRadiogroup({
          keys,
          activeKey: active,
          onSelect
        })
        return { keys, active, ...radiogroup }
      },
      template: `
        <div ref="radiogroupRef" v-bind="radiogroupAttrs" aria-label="Prevented" @keydown="onKeydown">
          <button v-for="k in keys" :key="k" type="button" v-bind="optionAttrs(k)">{{ k }}</button>
        </div>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    event.preventDefault()
    wrapper.get('[role="radiogroup"]').element.dispatchEvent(event)
    await nextTick()

    expect(onSelect).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
