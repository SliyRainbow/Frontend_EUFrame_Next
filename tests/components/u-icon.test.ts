import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'

const { default: UIcon } = await import('../../app/components/ui/UIcon.vue')
const { resolveLocalIconName } = await import('../../app/utils/iconRegistry')

const coreShellIcons = [
  'house',
  'search',
  'bell',
  'circle-alert',
  'triangle-alert',
  'sparkles'
]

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

  it('bundles every icon the app names literally, so none falls back to the question mark', () => {
    // MDI 只打包用到的子集（app/utils/mdiIcons.ts + mdiIconsExtended.ts）；新用一个没收进去的名字会静默显示成问号
    const files = readdirSync(resolve(process.cwd(), 'app'), { recursive: true, encoding: 'utf8' })
      .filter(file => /\.(vue|ts)$/.test(file) && !file.endsWith('mdi-icons.ts'))
    const names = new Set(files.flatMap(file =>
      [...readFileSync(resolve(process.cwd(), 'app', file), 'utf8').matchAll(/\bi-(?:lucide|mdi)-[a-z0-9]+(?:-[a-z0-9]+)*/g)].map(match => match[0])))

    const unresolved = [...names].filter(name => name !== 'i-lucide-circle-help' && resolveLocalIconName(name) === 'lucide:circle-help')

    expect(names.size).toBeGreaterThan(100)
    expect(unresolved).toEqual([])
  })

  it('renders core shell icons synchronously for SSR without making a network request', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const wrappers = coreShellIcons.map(icon => mount(UIcon, {
      props: { name: `i-lucide-${icon}` }
    }))

    for (const wrapper of wrappers) {
      // 同步首次渲染（等同 SSR 输出）即包含完整矢量路径，无需等待 onMounted / nextTick
      const svg = wrapper.get('svg')
      expect(svg.attributes('viewBox')).toMatch(/^0 0 \d+ \d+$/)
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(wrappers[0]?.html()).toContain('stroke="currentColor"')
    expect(wrappers[0]?.html()).not.toContain('<path fill="currentColor"')
    expect(fetchSpy).not.toHaveBeenCalled()

    for (const wrapper of wrappers) wrapper.unmount()
    fetchSpy.mockRestore()
  })

  it('renders moved creator icons from the local extended chunk without making a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const wrappers = creatorIcons.map(icon => mount(UIcon, {
      props: { name: `i-lucide-${icon}` }
    }))

    await vi.dynamicImportSettled()
    await flushPromises()

    for (const wrapper of wrappers) {
      const svg = wrapper.get('svg')
      expect(svg.attributes('viewBox')).toMatch(/^0 0 \d+ \d+$/)
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(wrappers[0]?.html()).toContain('stroke="currentColor"')
    expect(wrappers[0]?.html()).not.toContain('<path fill="currentColor"')
    expect(fetchSpy).not.toHaveBeenCalled()

    for (const wrapper of wrappers) wrapper.unmount()
    fetchSpy.mockRestore()
  })
})
