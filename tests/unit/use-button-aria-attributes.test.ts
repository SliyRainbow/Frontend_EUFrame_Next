import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import ActionButton from '../../app/components/ui/ActionButton.vue'
import IconButton from '../../app/components/ui/IconButton.vue'
import { useButtonAriaAttributes, type ButtonAriaProps } from '../../app/composables/ui/useButtonAriaAttributes'

const ICON_STUB = { props: ['name'], template: '<i :data-icon="name" />' }

describe('useButtonAriaAttributes', () => {
  it('returns undefined bindings when all ARIA props are unset or empty', () => {
    const props = reactive<ButtonAriaProps>({
      ariaExpanded: undefined,
      ariaPressed: undefined,
      ariaControls: '',
      ariaHaspopup: undefined,
      ariaCurrent: undefined
    })

    const bindings = useButtonAriaAttributes(props)

    expect(bindings.resolvedAriaExpanded.value).toBeUndefined()
    expect(bindings.resolvedAriaPressed.value).toBeUndefined()
    expect(bindings.resolvedAriaControls.value).toBeUndefined()
    expect(bindings.resolvedAriaHaspopup.value).toBeUndefined()
    expect(bindings.resolvedAriaCurrent.value).toBeUndefined()
  })

  it('normalizes boolean and string ARIA values reactively', () => {
    const props = reactive<ButtonAriaProps>({
      ariaExpanded: false,
      ariaPressed: true,
      ariaControls: 'panel-1',
      ariaHaspopup: false,
      ariaCurrent: true
    })

    const bindings = useButtonAriaAttributes(props)

    expect(bindings.resolvedAriaExpanded.value).toBe('false')
    expect(bindings.resolvedAriaPressed.value).toBe('true')
    expect(bindings.resolvedAriaControls.value).toBe('panel-1')
    expect(bindings.resolvedAriaHaspopup.value).toBe('false')
    expect(bindings.resolvedAriaCurrent.value).toBe('true')

    props.ariaExpanded = true
    props.ariaPressed = 'mixed'
    props.ariaControls = ''
    props.ariaHaspopup = 'dialog'
    props.ariaCurrent = 'page'

    expect(bindings.resolvedAriaExpanded.value).toBe('true')
    expect(bindings.resolvedAriaPressed.value).toBe('mixed')
    expect(bindings.resolvedAriaControls.value).toBeUndefined()
    expect(bindings.resolvedAriaHaspopup.value).toBe('dialog')
    expect(bindings.resolvedAriaCurrent.value).toBe('page')
  })

  it('emits identical ARIA attributes from IconButton and ActionButton for boolean, string, and undefined inputs', () => {
    const cases: Array<{ name: string, ariaProps: ButtonAriaProps }> = [
      {
        name: 'boolean values',
        ariaProps: {
          ariaExpanded: false,
          ariaPressed: true,
          ariaControls: 'drawer-1',
          ariaHaspopup: true,
          ariaCurrent: false
        }
      },
      {
        name: 'string token values',
        ariaProps: {
          ariaExpanded: 'true',
          ariaPressed: 'mixed',
          ariaControls: 'menu-1',
          ariaHaspopup: 'menu',
          ariaCurrent: 'location'
        }
      },
      {
        name: 'undefined and empty values',
        ariaProps: {
          ariaExpanded: undefined,
          ariaPressed: undefined,
          ariaControls: '',
          ariaHaspopup: undefined,
          ariaCurrent: undefined
        }
      }
    ]

    const ariaAttrs = ['aria-expanded', 'aria-pressed', 'aria-controls', 'aria-haspopup', 'aria-current'] as const

    for (const { ariaProps } of cases) {
      const iconWrapper = mount(IconButton, {
        props: { label: 'Toggle', ...ariaProps },
        global: { stubs: { UIcon: ICON_STUB } }
      })
      const actionWrapper = mount(ActionButton, {
        props: { label: 'Toggle', ...ariaProps },
        slots: { default: 'Toggle' },
        global: { stubs: { UIcon: ICON_STUB } }
      })

      const iconButton = iconWrapper.get('button')
      const actionButton = actionWrapper.get('button')

      for (const attr of ariaAttrs) {
        expect(iconButton.attributes(attr)).toBe(actionButton.attributes(attr))
      }

      iconWrapper.unmount()
      actionWrapper.unmount()
    }
  })
})
