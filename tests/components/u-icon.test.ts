import { mount } from '@vue/test-utils'

vi.mock('#imports', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  defineNuxtPlugin: (plugin: unknown) => plugin
}))

const { default: UIcon } = await import('../../app/components/UIcon.vue')
const { resolveLocalIconName } = await import('../../app/plugins/icon.client')

const creatorIcons = [
  'save',
  'send',
  'circle-alert',
  'triangle-alert',
  'file-warning',
  'circle-plus',
  'trash-2',
  'arrow-up',
  'arrow-down'
]

describe('UIcon local collections', () => {
  it('resolves creator Lucide icons to the bundled Lucide collection', () => {
    for (const icon of creatorIcons) {
      expect(resolveLocalIconName(`i-lucide-${icon}`)).toBe(`lucide:${icon}`)
    }
  })

  it('keeps explicit MDI names and legacy aliases compatible', () => {
    expect(resolveLocalIconName('i-mdi-account-multiple')).toBe('mdi:account-multiple')
    expect(resolveLocalIconName('i-lucide-house-outline')).toBe('mdi:home-outline')
    expect(resolveLocalIconName('i-lucide-video-filled')).toBe('mdi:video')
  })

  it('renders real local SVG markup without making a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const wrappers = creatorIcons.map(icon => mount(UIcon, {
      props: { name: `i-lucide-${icon}` }
    }))

    for (const wrapper of wrappers) {
      await wrapper.vm.$nextTick()
      const svg = wrapper.get('svg')
      expect(svg.attributes('viewBox')).toMatch(/^0 0 \d+ \d+$/)
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(wrappers[0]?.html()).toContain('stroke="currentColor"')
    expect(wrappers[0]?.html()).not.toContain('<path fill="currentColor"')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
