import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import AppShell from '../../../app/components/layout/AppShell.vue'
import { useMusicPlayer } from '../../../app/composables/music/useMusicPlayer'
import { fakeMusicRuntime, musicTrack } from '../../fixtures/music-player'

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return path.endsWith('.vue') ? [path] : []
  })
}

function zIndexOf(classes: string | string[]): number | null {
  const match = [classes].flat().join(' ').match(/(?:^|\s)z-(?:\[(\d+)\]|(\d+))(?=\s|$)/)
  return match ? Number(match[1] ?? match[2]) : null
}

/** 页面里带层级的吸顶 / 吸底条（外壳自己的不算）：滚动时它们就贴在顶栏下面。 */
function stickyPageBars(): Array<{ file: string, z: number }> {
  const shellDir = join(process.cwd(), 'app', 'components', 'layout')
  return vueFiles(join(process.cwd(), 'app'))
    .filter(file => !file.startsWith(shellDir))
    .flatMap((file) => {
      const source = readFileSync(file, 'utf8')
      return [...source.matchAll(/["'`]([^"'`]*\bsticky\b[^"'`]*)["'`]/g)]
        .map(([, classes]) => zIndexOf(classes!))
        .filter((z): z is number => z !== null)
        .map(z => ({ file: relative(process.cwd(), file).replace(/\\/g, '/'), z }))
    })
}

const global = {
  stubs: {
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    },
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

describe('AppShell', () => {
  it('renders sidebar topbar content region and footer', () => {
    const wrapper = mount(AppShell, {
      slots: {
        default: '<div data-testid="page-slot">Page content</div>'
      },
      global
    })

    expect(wrapper.find('[data-testid="app-shell"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-sidebar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-topbar"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="app-content"]').text()).toContain('Page content')
    expect(wrapper.find('[data-testid="app-footer"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-dialog-host"]').exists()).toBe(false)
  })

  it('passes creator mode into the shared topbar without changing shell regions', () => {
    const wrapper = mount(AppShell, { props: { mode: 'creator' }, global })

    expect(wrapper.find('[data-testid="creator-return-home"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-return-home"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-new-work"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="checkin-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="app-sidebar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-footer"]').exists()).toBe(true)
  })

  it('mounts MascotCompanion across public, creator, and merchant shells while keeping admin excluded', () => {
    const mascotGlobal = {
      ...global,
      stubs: {
        ...global.stubs,
        ClientOnly: { template: '<slot />' },
        MascotCompanion: { template: '<div data-testid="mascot-companion-stub" />' },
        MiniPlayerBar: true,
        ThemeEditorPanel: true
      }
    }

    for (const mode of ['public', 'creator', 'merchant'] as const) {
      const wrapper = mount(AppShell, { props: { mode }, global: mascotGlobal })
      expect(wrapper.find('[data-testid="mascot-companion-stub"]').exists()).toBe(true)
      wrapper.unmount()
    }

    const adminWrapper = mount(AppShell, { props: { mode: 'admin' }, global: mascotGlobal })
    expect(adminWrapper.find('[data-testid="mascot-companion-stub"]').exists()).toBe(false)
    adminWrapper.unmount()
  })

  it('defers mounting MiniPlayerBar until a track is queued, latches it after stop, and excludes admin mode', async () => {
    const musicPlayer = useMusicPlayer()
    musicPlayer.stop()

    const playerGlobal = {
      ...global,
      stubs: {
        ...global.stubs,
        ClientOnly: { template: '<slot />' },
        MascotCompanion: true,
        MiniPlayerBar: { template: '<div data-testid="mini-player-stub" />' },
        ThemeEditorPanel: true
      }
    }

    try {
      for (const mode of ['public', 'creator', 'merchant', 'admin'] as const) {
        const wrapper = mount(AppShell, { props: { mode }, global: playerGlobal })
        expect(wrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(false)
        wrapper.unmount()
      }

      const wrapper = mount(AppShell, { props: { mode: 'public' }, global: playerGlobal })
      expect(wrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(false)

      // Metadata alone with an empty queue must not mount MiniPlayerBar.
      const sampleMeta = fakeMusicRuntime(undefined, { artist: 'Test Artist' }).meta.value
      musicPlayer.meta.value = sampleMeta
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(false)

      // Queuing a track mounts MiniPlayerBar.
      musicPlayer.queue.value = [musicTrack('track-1', 'Test Track')]
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(true)

      // Stopping playback keeps MiniPlayerBar mounted so its internal leave transition can finish.
      musicPlayer.stop()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(true)
      wrapper.unmount()

      // Admin mode stays excluded even when a track is already queued.
      musicPlayer.meta.value = sampleMeta
      musicPlayer.queue.value = [musicTrack('track-1', 'Test Track')]
      const adminWrapper = mount(AppShell, { props: { mode: 'admin' }, global: playerGlobal })
      await adminWrapper.vm.$nextTick()
      expect(adminWrapper.find('[data-testid="mini-player-stub"]').exists()).toBe(false)
      adminWrapper.unmount()
    } finally {
      musicPlayer.stop()
    }
  })

  it('async-loads and renders the real MiniPlayerBar once a track is queued', async () => {
    const musicPlayer = useMusicPlayer()
    musicPlayer.stop()

    const wrapper = mount(AppShell, {
      global: {
        ...global,
        stubs: {
          ...global.stubs,
          ClientOnly: { template: '<slot />' },
          MascotCompanion: true,
          ThemeEditorPanel: true
        }
      }
    })

    try {
      await vi.dynamicImportSettled()
      await flushPromises()
      expect(wrapper.find('[data-testid="mini-player-bar"]').exists()).toBe(false)

      musicPlayer.meta.value = fakeMusicRuntime(undefined, { artist: 'Async Artist' }).meta.value
      musicPlayer.queue.value = [musicTrack('async-1', 'Async Track')]
      await vi.dynamicImportSettled()
      await flushPromises()
      expect(wrapper.find('[data-testid="mini-player-bar"]').exists()).toBe(true)

      musicPlayer.stop()
      await flushPromises()
      expect(wrapper.find('[data-testid="mini-player-bar"]').exists()).toBe(false)
    } finally {
      musicPlayer.stop()
      wrapper.unmount()
    }
  })

  it('binds sidebar width to the collapsed state and handles rapid toggles', async () => {
    const wrapper = mount(AppShell, {
      global
    })
    const shell = wrapper.get('[data-testid="app-shell"]')

    expect(shell.attributes('data-sidebar-collapsed')).toBe('false')
    expect(shell.classes()).toContain('lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]')
    expect(shell.attributes('style')).toContain('--sidebar-width: 16.5rem')
    expect(shell.classes()).not.toContain('lg:transition-[grid-template-columns]')
    expect(shell.classes()).not.toContain('lg:duration-200')
    expect(wrapper.get('[data-testid="app-frame"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'min-h-0', 'min-w-0', 'flex-1', 'flex-col', 'lg:h-full'])
    )

    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('data-sidebar-collapsed')).toBe('true')
    // 宽度变量必须与折叠状态一致：静态 style 会在重渲染时把 GSAP 写入的
    // 折叠宽度覆盖回展开值（文章详情页侧栏异常展开的根因），所以必须走绑定。
    expect(shell.attributes('style')).toContain('--sidebar-width: 5.25rem')

    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('style')).toContain('--sidebar-width: 16.5rem')
    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('data-sidebar-collapsed')).toBe('true')
    expect(shell.attributes('style')).toContain('--sidebar-width: 5.25rem')
  })

  it('locks shell to viewport height so long content scrolls inside main without pushing the sidebar user menu off-screen', () => {
    const wrapper = mount(AppShell, {
      slots: {
        default: '<div data-testid="page-slot" style="height: 4000px;">tall page</div>'
      },
      global
    })

    const shellClasses = wrapper.get('[data-testid="app-shell"]').classes()
    expect(shellClasses).toContain('h-screen')
    expect(shellClasses).not.toContain('min-h-screen')

    const mainClasses = wrapper.get('[data-testid="app-content"]').classes()
    expect(mainClasses).toContain('overflow-auto')
  })

  it('uses a single-column mobile and tablet shell before the desktop sidebar breakpoint', () => {
    const wrapper = mount(AppShell, { global })
    const shellClasses = wrapper.get('[data-testid="app-shell"]').classes()

    expect(shellClasses).toEqual(expect.arrayContaining(['relative', 'h-screen', 'overflow-hidden', 'lg:grid']))
    expect(shellClasses).not.toContain('grid')
    expect(wrapper.get('[data-testid="desktop-sidebar-region"]').classes()).toEqual(
      expect.arrayContaining(['hidden', 'lg:block', 'relative', 'z-50'])
    )
  })

  it('layers the topbar above sticky page bars and below the sidebar and its mobile backdrop', async () => {
    // 签到、搜索联想这些小窗长在顶栏里、往下伸进页面。主题开了整站背景时顶栏带 backdrop-filter，
    // 自成层叠上下文，小窗的 z-index 只在顶栏里面算数，所以顶栏自己要定位并带层级，
    // 才压得过排在它后面的页面内容；手机侧栏遮罩、抽屉和桌面侧栏打开时本来就该盖住顶栏。
    const wrapper = mount(AppShell, { global })
    await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
    const layer = (testId: string) => zIndexOf(wrapper.get(`[data-testid="${testId}"]`).classes())
    const topbar = layer('app-topbar')

    expect(wrapper.get('[data-testid="app-topbar"]').classes()).toContain('relative')
    expect(topbar).not.toBeNull()

    const bars = stickyPageBars()
    // 扫描本身要扫到东西：首页吸顶的频道条就在其中
    expect(bars.map(bar => bar.file)).toContain('app/pages/index.vue')
    expect(bars.filter(bar => bar.z >= topbar!)).toEqual([])

    expect(topbar!).toBeLessThan(layer('mobile-sidebar-backdrop')!)
    expect(layer('mobile-sidebar-backdrop')!).toBeLessThan(layer('mobile-sidebar-drawer')!)
    expect(topbar!).toBeLessThan(layer('desktop-sidebar-region')!)
  })

  it('opens a mobile sidebar drawer from the topbar menu button', async () => {
    const wrapper = mount(AppShell, { global })

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toEqual(
      expect.arrayContaining(['transition-transform', 'duration-200', '-translate-x-full'])
    )
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(false)

    await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toContain('translate-x-0')
    expect(wrapper.get('[data-testid="mobile-sidebar-backdrop"]').classes()).toEqual(expect.arrayContaining(['bg-slate-950/40', 'dark:bg-black/60']))

    await wrapper.get('[data-testid="mobile-sidebar-drawer"] [data-nav-key="video"]').trigger('click')

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(false)
  })

  it('teleports the mobile footer into main content flow and restores it to the dock on desktop resize', async () => {
    const listeners = new Set<() => void>()
    let isMobile = true
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return query === '(max-width: 1023px)' ? isMobile : false
      },
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
      dispatchEvent: vi.fn()
    }))

    try {
      const wrapper = mount(AppShell, {
        attachTo: document.body,
        slots: { default: '<div data-testid="page-slot">Mobile browse</div>' },
        global: {
          ...global,
          stubs: {
            ...global.stubs,
            ClientOnly: { template: '<slot />' },
            MascotCompanion: { template: '<div />' },
            MiniPlayerBar: true,
            ThemeEditorPanel: { template: '<div />' }
          }
        }
      })
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-testid="mobile-footer-host"] [data-testid="app-footer"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="app-footer-dock"] [data-testid="app-footer"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="app-footer-dock"]').attributes('data-has-actions')).toBe('false')
      expect(wrapper.find('[data-testid="mobile-sidebar-drawer"] [data-testid="sidebar-docs"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-docs"]').exists()).toBe(true)

      await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
      expect(wrapper.find('[data-testid="mobile-sidebar-drawer"] [data-testid="sidebar-docs"]').exists()).toBe(true)

      isMobile = false
      for (const listener of listeners) listener()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-testid="mobile-footer-host"] [data-testid="app-footer"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="app-footer-dock"] [data-testid="app-footer"]').exists()).toBe(true)

      wrapper.unmount()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('mounts only the desktop AppSidebar on initial render across all modes and keeps the closed mobile drawer empty', () => {
    for (const mode of ['public', 'creator', 'admin', 'merchant'] as const) {
      const wrapper = mount(AppShell, { props: { mode }, global })

      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(1)
      expect(wrapper.find('[data-testid="desktop-sidebar-region"] [data-testid="app-sidebar"]').exists()).toBe(true)

      const drawer = wrapper.get('[data-testid="mobile-sidebar-drawer"]')
      expect(drawer.attributes('id')).toBe('mobile-sidebar-drawer')
      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.attributes('inert')).toBeDefined()
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(false)

      wrapper.unmount()
    }
  })

  it('mounts mobile AppSidebar on open, keeps it during the close transition, and unmounts it on transform transitionend or fallback timer', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(AppShell, { global })
      const drawer = wrapper.get('[data-testid="mobile-sidebar-drawer"]')

      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(1)

      // Open drawer -> mounts second AppSidebar inside #mobile-sidebar-drawer.
      await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(2)
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      // Close via backdrop -> stays mounted during slide-out transition.
      await wrapper.get('[data-testid="mobile-sidebar-backdrop"]').trigger('click')
      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      // Non-transform transitionend does not unmount prematurely.
      const opacityEvent = new Event('transitionend')
      Object.defineProperty(opacityEvent, 'propertyName', { value: 'opacity' })
      drawer.element.dispatchEvent(opacityEvent)
      await wrapper.vm.$nextTick()
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      // Transform transitionend on the drawer unmounts the mobile AppSidebar.
      const transformEvent = new Event('transitionend')
      Object.defineProperty(transformEvent, 'propertyName', { value: 'transform' })
      drawer.element.dispatchEvent(transformEvent)
      await wrapper.vm.$nextTick()
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(false)
      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(1)

      // Re-open, close via sidebar collapse button, then re-open before fallback expires -> stays mounted.
      await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)
      await wrapper.get('[data-testid="mobile-sidebar-drawer"] [data-testid="sidebar-toggle"]').trigger('click')
      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      vi.advanceTimersByTime(100)
      await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
      vi.advanceTimersByTime(300)
      await wrapper.vm.$nextTick()
      expect(drawer.attributes('data-open')).toBe('true')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      // Close via navigation link without transitionend -> fallback timer unmounts mobile AppSidebar.
      await wrapper.get('[data-testid="mobile-sidebar-drawer"] [data-nav-key="video"]').trigger('click')
      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      vi.advanceTimersByTime(260)
      await wrapper.vm.$nextTick()
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(false)
      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(1)

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('unmounts the mobile AppSidebar immediately on close when prefers-reduced-motion is enabled', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))

    try {
      const wrapper = mount(AppShell, { global })
      const drawer = wrapper.get('[data-testid="mobile-sidebar-drawer"]')

      await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(true)

      await wrapper.get('[data-testid="mobile-sidebar-backdrop"]').trigger('click')
      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.find('[data-testid="app-sidebar"]').exists()).toBe(false)
      expect(wrapper.findAll('[data-testid="app-sidebar"]')).toHaveLength(1)

      wrapper.unmount()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })
})
