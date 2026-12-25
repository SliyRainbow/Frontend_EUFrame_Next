import { mount } from '@vue/test-utils'
import AdminIconPicker from '../../../app/components/admin/AdminIconPicker.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    SearchField: {
      props: ['modelValue', 'placeholder', 'testId'],
      emits: ['update:modelValue'],
      template: '<input :data-testid="testId" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    }
  }
}

describe('AdminIconPicker', () => {
  it('opens the visual catalog, filters by bilingual keywords, selects an icon, and supports clearing', async () => {
    const wrapper = mount(AdminIconPicker, {
      props: {
        modelValue: '',
        label: '分类图标',
        testId: 'picker'
      },
      global
    })

    expect(wrapper.get('[data-testid="picker-label"]').text()).toContain('默认')
    expect(wrapper.find('[data-testid="picker-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="picker-clear"]').exists()).toBe(false)

    await wrapper.get('[data-testid="picker-trigger"]').trigger('click')
    expect(wrapper.find('[data-testid="picker-panel"]').exists()).toBe(true)

    await wrapper.get('[data-testid="picker-search"]').setValue('手柄')
    expect(wrapper.find('[data-testid="picker-option-i-lucide-gamepad-2"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="picker-option-i-lucide-film"]').exists()).toBe(false)

    await wrapper.get('[data-testid="picker-option-i-lucide-gamepad-2"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['i-lucide-gamepad-2']])
    expect(wrapper.find('[data-testid="picker-panel"]').exists()).toBe(false)

    await wrapper.setProps({ modelValue: 'i-lucide-gamepad-2' })
    expect(wrapper.get('[data-testid="picker-label"]').text()).toContain('游戏手柄')
    await wrapper.get('[data-testid="picker-clear"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    wrapper.unmount()
  })
})
