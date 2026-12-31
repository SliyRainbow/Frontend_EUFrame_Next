import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { mount } from '@vue/test-utils'
import ActionButton from '../../../app/components/ui/ActionButton.vue'
import IconButton from '../../../app/components/ui/IconButton.vue'

const COMPONENTS_ROOT = join(process.cwd(), 'app/components')

const FORBIDDEN_ARIA_ATTR_RE = /\b(?::|v-bind:)?(?:aria-expanded|aria-pressed|aria-controls|aria-current)\b|\brole\s*=\s*["']radio["']/
const MD_OPEN_TAG_RE = /<(md-[a-z-]+|component\b)([\s\S]*?)>/g
const RADIATABLE_MD_BIND_RE = /\bv-bind\s*=\s*["'](?:optionAttrs|radiogroupAttrs)\b/

function collectVueFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectVueFiles(fullPath))
    } else if (entry.isFile() && fullPath.endsWith('.vue')) {
      results.push(fullPath)
    }
  }
  return results.sort()
}

describe('Static guard: no unforwarded ARIA state bindings on <md-*> hosts', () => {
  it('ensures no component template binds aria-expanded, aria-pressed, aria-controls, aria-current, or role="radio" onto <md-*> elements', () => {
    const violations: string[] = []

    for (const filePath of collectVueFiles(COMPONENTS_ROOT)) {
      const source = readFileSync(filePath, 'utf8')
      const templateMatch = source.match(/<template>([\s\S]*)<\/template>/)
      if (!templateMatch) continue

      const templateContent = templateMatch[1] ?? ''
      const templateOffset = templateMatch.index ?? 0

      let match: RegExpExecArray | null
      MD_OPEN_TAG_RE.lastIndex = 0
      while ((match = MD_OPEN_TAG_RE.exec(templateContent)) !== null) {
        const tag = match[1] ?? ''
        const attrs = match[2] ?? ''
        if (tag === 'component' && !/md-[a-z-]+/.test(attrs)) continue

        const hasForbiddenAria = FORBIDDEN_ARIA_ATTR_RE.test(attrs)
        const hasMdRadioBind = tag.startsWith('md-') && RADIATABLE_MD_BIND_RE.test(attrs)
        if (hasForbiddenAria || hasMdRadioBind) {
          const lineNumber = source.slice(0, templateOffset + match.index).split('\n').length
          const relPath = relative(process.cwd(), filePath).replace(/\\/g, '/')
          violations.push(`${relPath}:${lineNumber} <${tag}> ${attrs.replace(/\s+/g, ' ').trim()}`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})

describe('Native stateful button primitives (IconButton & ActionButton)', () => {
  it('binds ARIA state props directly onto the native <button> in IconButton', async () => {
    const wrapper = mount(IconButton, {
      props: {
        label: 'Toggle drawer',
        icon: 'i-lucide-menu',
        variant: 'standard',
        ariaExpanded: false,
        ariaPressed: 'mixed',
        ariaControls: 'drawer-panel',
        ariaHaspopup: 'dialog',
        ariaCurrent: 'page'
      },
      global: {
        stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } }
      }
    })

    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toBe('Toggle drawer')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.attributes('aria-pressed')).toBe('mixed')
    expect(button.attributes('aria-controls')).toBe('drawer-panel')
    expect(button.attributes('aria-haspopup')).toBe('dialog')
    expect(button.attributes('aria-current')).toBe('page')

    await wrapper.setProps({ ariaExpanded: true })
    expect(button.attributes('aria-expanded')).toBe('true')
  })

  it('renders native <button> variants, icons, disabled guard, and ARIA state props in ActionButton', async () => {
    const wrapper = mount(ActionButton, {
      props: {
        variant: 'outlined',
        icon: 'i-lucide-plus',
        trailingIcon: 'i-lucide-chevron-down',
        ariaExpanded: false,
        ariaPressed: true,
        ariaControls: 'menu-panel',
        ariaHaspopup: 'menu',
        ariaCurrent: 'true'
      },
      slots: {
        default: 'Follow'
      },
      global: {
        stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } }
      }
    })

    const button = wrapper.get('button')
    expect(button.classes()).toContain('ui-action')
    expect(button.classes()).toContain('ui-action--outlined')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-controls')).toBe('menu-panel')
    expect(button.attributes('aria-haspopup')).toBe('menu')
    expect(button.attributes('aria-current')).toBe('true')
    expect(button.find('[data-icon="i-lucide-plus"]').exists()).toBe(true)
    expect(button.find('[data-icon="i-lucide-chevron-down"]').exists()).toBe(true)

    await button.trigger('click')
    expect(wrapper.emitted('click')).toHaveLength(1)

    await wrapper.setProps({ disabled: true })
    await button.trigger('click')
    expect(wrapper.emitted('click')).toHaveLength(1)
  })
})
