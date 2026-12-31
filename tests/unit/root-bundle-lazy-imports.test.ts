import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'
import { useAuthDialogSync } from '../../app/composables/auth/useAuthDialogSync'
import { extendedLucideIconNames } from '../../app/utils/lucideIcons'
import { extendedMdiIconNames } from '../../app/utils/mdiIcons'

const sessionState = {
  currentUser: ref<{ id: string, role: string } | null>(null),
  isAuthenticated: ref(false),
  bootRefreshPending: ref(false)
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => sessionState
}))

function readAppFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

describe('root entry lazy-loading regression guards', () => {
  it('keeps deferred overlays out of static imports in app/app.vue and preserves synchronous setup', () => {
    const source = readAppFile('app/app.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MusicImmersiveOverlay\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AuthDialog\.vue/m)
    expect(source).toContain("defineAsyncComponent(() => import('./components/content/music/MusicImmersiveOverlay.vue'))")
    expect(source).toContain("defineAsyncComponent(() => import('./components/auth/AuthDialog.vue'))")
    expect(source).not.toMatch(/^\s*await\s+/m)
  })

  it('keeps AdminCommandPalette out of static imports in AppTopbar.vue', () => {
    const source = readAppFile('app/components/layout/AppTopbar.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminCommandPalette\.vue/m)
    expect(source).toContain("defineAsyncComponent(() => import('./AdminCommandPalette.vue'))")
  })

  it('keeps ImageLightbox out of static imports in ImageLightboxHost.vue', () => {
    const source = readAppFile('app/components/content/common/ImageLightboxHost.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ImageLightbox\.vue/m)
    expect(source).toContain("defineAsyncComponent(() => import('./ImageLightbox.vue'))")
  })

  it('keeps SignInCalendar and popover body out of static imports in CheckInPopover.vue', () => {
    const source = readAppFile('app/components/layout/CheckInPopover.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*SignInCalendar\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*CheckInPopoverPanel\.vue/m)
    expect(source).toContain("defineAsyncComponent(() => import('./CheckInPopoverPanel.vue'))")
  })

  it('keeps gsap out of static imports in app/utils/routeTransition.ts', () => {
    const source = readAppFile('app/utils/routeTransition.ts')
    expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*['"]gsap['"]/m)
    expect(source).toContain("import('gsap')")
  })

  it('keeps gsap out of static imports in HomeFeedPanel.vue and ProductPrice.vue', () => {
    for (const file of [
      'app/components/content/home/HomeFeedPanel.vue',
      'app/components/commerce/ProductPrice.vue'
    ]) {
      const source = readAppFile(file)
      expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*['"]gsap['"]/m)
      expect(source).toContain("import('gsap')")
    }
  })

  it('keeps extended Lucide icons out of static imports in app/utils/iconRegistry.ts', () => {
    const source = readAppFile('app/utils/iconRegistry.ts')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*lucideIconsExtended/m)
    expect(source).toContain("import('./lucideIconsExtended')")
  })

  it('keeps extended MDI icons out of static imports in app/utils/iconRegistry.ts', () => {
    const source = readAppFile('app/utils/iconRegistry.ts')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*mdiIconsExtended/m)
    expect(source).toContain("import('./mdiIconsExtended')")
  })

  it('keeps static core icon collections within the root bundle byte budget', () => {
    const lucideBytes = Buffer.byteLength(readAppFile('app/utils/lucideIcons.ts'), 'utf8')
    const mdiBytes = Buffer.byteLength(readAppFile('app/utils/mdiIcons.ts'), 'utf8')
    expect(lucideBytes + mdiBytes).toBeLessThan(45_000)
  })
})

describe('useAuthDialogSync before AuthDialog loads', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    sessionState.currentUser.value = null
    sessionState.isAuthenticated.value = false
    sessionState.bootRefreshPending.value = false
    const dialog = useAuthDialog()
    dialog.closeAuthDialog()
    dialog.dismissedPath.value = ''
  })

  it('syncs route auth query and post-login role redirect without mounting AuthDialog', async () => {
    setMockRoute({ path: '/', query: {} })
    const Host = defineComponent({
      setup() {
        useAuthDialogSync()
        return () => h('div')
      }
    })
    const wrapper = mount(Host)

    setMockRoute({ path: '/', query: { auth: 'login', redirect: '/creator/content' } })
    await nextTick()
    expect(useAuthDialog().authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/creator/content'
    })

    sessionState.currentUser.value = { id: '42', role: 'USER' }
    sessionState.isAuthenticated.value = true
    await nextTick()
    expect(useAuthDialog().authDialog.value.open).toBe(false)
    expect(navigateTo).toHaveBeenCalledWith('/creator/content', { replace: true })

    wrapper.unmount()
  })
})

describe('lazy extended Lucide icon loading', () => {
  it('loads extended Lucide icons on demand via local chunk with zero network fetch calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const sampleExtended = [...extendedLucideIconNames][0]
    expect(sampleExtended).toBeTruthy()

    const { default: UIcon } = await import('../../app/components/ui/UIcon.vue')
    const { resolveLocalIconName } = await import('../../app/utils/iconRegistry')

    expect(resolveLocalIconName(`i-lucide-${sampleExtended}`)).toBe(`lucide:${sampleExtended}`)

    const wrapper = mount(UIcon, {
      props: { name: `i-lucide-${sampleExtended}` }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    const svg = wrapper.get('svg')
    expect(svg.element.children.length).toBeGreaterThan(0)
    expect(svg.html()).toContain('currentColor')
    expect(fetchSpy).not.toHaveBeenCalled()

    wrapper.unmount()
    fetchSpy.mockRestore()
  })
})

describe('lazy extended MDI icon loading', () => {
  it('loads extended MDI icons and legacy MDI aliases on demand via local chunk with zero network fetch calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const sampleExtendedMdi = [...extendedMdiIconNames][0]
    expect(sampleExtendedMdi).toBeTruthy()

    const { default: UIcon } = await import('../../app/components/ui/UIcon.vue')
    const { resolveLocalIconName } = await import('../../app/utils/iconRegistry')

    expect(resolveLocalIconName(`i-mdi-${sampleExtendedMdi}`)).toBe(`mdi:${sampleExtendedMdi}`)
    expect(resolveLocalIconName('i-lucide-layout-dashboard-filled')).toBe('mdi:view-dashboard')

    const directWrapper = mount(UIcon, {
      props: { name: `i-mdi-${sampleExtendedMdi}` }
    })
    const aliasWrapper = mount(UIcon, {
      props: { name: 'i-lucide-layout-dashboard-filled' }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    for (const wrapper of [directWrapper, aliasWrapper]) {
      const svg = wrapper.get('svg')
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(fetchSpy).not.toHaveBeenCalled()

    directWrapper.unmount()
    aliasWrapper.unmount()
    fetchSpy.mockRestore()
  })
})
