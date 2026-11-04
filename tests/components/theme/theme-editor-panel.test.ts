/**
 * 主题编辑器：从自己保存的主题开始改，改动立刻成为整站生效的主题（草稿）；保存后写进当前用户的资料并关上；
 * 有没保存的改动时关闭先问，放弃就回到保存过的样子；预设只换外观、不动自己排好的布局；
 * 快捷入口指向站外的不让存；侧栏入口能排先后、能藏，首页频道至少留一个。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks, useState } from '#imports'
import ThemeEditorPanel from '../../../app/components/theme/ThemeEditorPanel.vue'
import ThemeHomeSection from '../../../app/components/theme/sections/ThemeHomeSection.vue'
import ThemeLayoutSection from '../../../app/components/theme/sections/ThemeLayoutSection.vue'
import { useThemeEditor } from '../../../app/composables/theme/useThemeEditor'
import { useUserTheme } from '../../../app/composables/theme/useUserTheme'
import { defaultThemeSettings, normalizeThemeSettings, type ThemeSettings } from '../../../app/features/theme/model/theme-settings'

const api = vi.hoisted(() => ({ fetchMyTheme: vi.fn(), saveMyTheme: vi.fn(), resetMyTheme: vi.fn() }))
vi.mock('../../../app/features/theme/api/theme', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/theme/api/theme')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const profile = vi.hoisted(() => ({ setTheme: vi.fn() }))
vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({ useCurrentUserProfile: () => profile }))

vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { computed, ref } = await import('vue')
  return { useFileUpload: () => ({ upload: vi.fn(), uploading: ref(false), accept: computed(() => 'image/png') }) }
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    Teleport: true
  }
}

const SAVED: ThemeSettings = normalizeThemeSettings({
  palette: { primary: '#1565c0' },
  sidebar: { hidden: ['market'] },
  home: { columns: 5 }
})

async function openEditor(saved: ThemeSettings | null = SAVED): Promise<VueWrapper> {
  api.fetchMyTheme.mockResolvedValue(saved ? { enabled: true, settings: saved, updatedAt: '2026-10-05T08:00:00Z' } : null)
  // 资料里正在用的主题
  useState('current-user-profile').value = saved ? { id: '7', theme: saved } : { id: '7', theme: null }
  const wrapper = mount(ThemeEditorPanel, { global })
  await useThemeEditor().start()
  await flushPromises()
  return wrapper
}

describe('ThemeEditorPanel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const key of ['theme-draft', 'theme-editor-baseline']) useState(key).value = null
    useState('theme-editor-open').value = false
    useState('theme-editor-busy').value = false
    for (const spy of Object.values(api)) spy.mockReset()
    for (const spy of Object.values(feedback)) spy.mockReset()
    profile.setTheme.mockReset()
  })

  it('starts from the saved theme and makes every edit the site-wide theme right away', async () => {
    const wrapper = await openEditor()

    expect(wrapper.find('[data-testid="theme-editor"]').exists()).toBe(true)
    expect(useThemeEditor().draft.value).toEqual(SAVED)
    expect(useThemeEditor().dirty.value).toBe(false)

    await wrapper.get('[data-testid="theme-palette-seed-2e7d32"]').trigger('click')

    expect(useThemeEditor().draft.value?.palette?.primary).toBe('#2e7d32')
    expect(useUserTheme().active.value?.palette?.primary).toBe('#2e7d32')
    expect(useThemeEditor().dirty.value).toBe(true)
  })

  it('saves and uses the theme, then closes', async () => {
    const wrapper = await openEditor()
    await wrapper.get('[data-testid="theme-palette-seed-2e7d32"]').trigger('click')
    const draft = JSON.parse(JSON.stringify(useThemeEditor().draft.value))
    api.saveMyTheme.mockImplementation(async ({ settings }) => ({ enabled: true, settings, updatedAt: '2026-10-05T09:00:00Z' }))

    await wrapper.get('[data-testid="theme-editor-save"]').trigger('click')
    await flushPromises()

    expect(api.saveMyTheme).toHaveBeenCalledWith({ enabled: true, settings: draft }, expect.anything())
    expect(profile.setTheme).toHaveBeenCalledWith(draft)
    expect(useThemeEditor().open.value).toBe(false)
    expect(useThemeEditor().draft.value).toBeNull()
    expect(feedback.success).toHaveBeenCalledWith('主题已保存')
  })

  it('asks before closing with unsaved changes and goes back to the saved look on discard', async () => {
    const wrapper = await openEditor()
    await wrapper.get('[data-testid="theme-editor-close"]').trigger('click')
    // 没改过：直接关
    expect(useThemeEditor().open.value).toBe(false)

    await useThemeEditor().start()
    await flushPromises()
    await wrapper.get('[data-testid="theme-palette-seed-2e7d32"]').trigger('click')
    await wrapper.get('[data-testid="theme-editor-close"]').trigger('click')
    expect(wrapper.get('[data-testid="theme-editor-close-dialog"]').text()).toContain('还没保存')
    expect(useThemeEditor().open.value).toBe(true)

    await wrapper.get('[data-testid="theme-editor-close-discard"]').trigger('click')
    expect(useThemeEditor().open.value).toBe(false)
    expect(useUserTheme().active.value).toEqual(SAVED)
    expect(api.saveMyTheme).not.toHaveBeenCalled()
  })

  it('applies a preset to the looks only and keeps the layout', async () => {
    const wrapper = await openEditor()

    await wrapper.get('[data-testid="theme-preset-sakura"]').trigger('click')

    const draft = useThemeEditor().draft.value!
    expect(draft.palette?.primary).toBe('#d81b60')
    expect(draft.font).toBe('ROUNDED')
    expect(draft.background.pattern).toBe('HEARTS')
    expect(draft.sidebar.hidden).toEqual(['market'])
    expect(draft.home.columns).toBe(5)
  })

  it('steps aside to show the whole page and comes back without losing the draft', async () => {
    const wrapper = await openEditor()
    await wrapper.get('[data-testid="theme-palette-seed-2e7d32"]').trigger('click')

    await wrapper.get('[data-testid="theme-editor-peek"]').trigger('click')
    expect(wrapper.get('[data-testid="theme-editor"]').attributes('style')).toContain('display: none')
    expect(useUserTheme().active.value?.palette?.primary).toBe('#2e7d32')

    await wrapper.get('[data-testid="theme-editor-resume"]').trigger('click')
    expect(wrapper.get('[data-testid="theme-editor"]').attributes('style') ?? '').not.toContain('display: none')
    expect(wrapper.find('[data-testid="theme-editor-resume"]').exists()).toBe(false)
    expect(useThemeEditor().dirty.value).toBe(true)
  })

  it('starts from the site default when there is no theme yet', async () => {
    await openEditor(null)
    expect(useThemeEditor().draft.value).toEqual(defaultThemeSettings())
  })

  it('will not save a shortcut that leads off this site', async () => {
    const wrapper = await openEditor()
    useThemeEditor().draft.value!.sidebar.shortcuts = [{ label: '钓鱼', path: '//evil.example.com', icon: null }]
    // 编辑时还没填对的值也不会出现在页面上：生效的主题是校验过的草稿
    expect(useUserTheme().active.value?.sidebar.shortcuts).toEqual([])

    await wrapper.get('[data-testid="theme-editor-save"]').trigger('click')
    await flushPromises()

    expect(api.saveMyTheme).not.toHaveBeenCalled()
    expect(feedback.error).toHaveBeenCalledWith('有快捷入口的名字或地址没填对，改好之后再保存')
  })
})

describe('theme editor sections', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('reorders and hides sidebar entries and adds the current page as a shortcut', async () => {
    let sidebar = defaultThemeSettings().sidebar
    const wrapper = mount(ThemeLayoutSection, {
      props: {
        sidebar,
        topbar: { hidden: [] },
        'onUpdate:sidebar': (next: typeof sidebar) => { sidebar = next; void wrapper.setProps({ sidebar: next }) },
        'onUpdate:topbar': () => {}
      },
      global
    })

    await wrapper.get('[data-testid="theme-sidebar-explore-home-down"]').trigger('click')
    expect(sidebar.order.slice(0, 2)).toEqual(['video', 'home'])

    const marketSwitch = wrapper.get('[data-testid="theme-sidebar-community-market-shown"]')
    ;(marketSwitch.element as HTMLElement & { selected: boolean }).selected = false
    await marketSwitch.trigger('change')
    expect(sidebar.hidden).toEqual(['market'])

    document.title = '水区 - EUFrame NEXT - 下一代小马同人收录与整理平台'
    await wrapper.get('[data-testid="theme-shortcut-add-current"]').trigger('click')
    expect(sidebar.shortcuts).toEqual([{ label: '水区', path: '/', icon: 'star' }])
  })

  it('keeps at least one home feed shown', async () => {
    let home = normalizeThemeSettings({ home: { feeds: { hidden: ['latest', 'following'] } } }).home
    const wrapper = mount(ThemeHomeSection, {
      props: { home, 'onUpdate:home': (next: typeof home) => { home = next } },
      global
    })

    const recommended = wrapper.get('[data-testid="theme-home-feed-recommended-shown"]')
    ;(recommended.element as HTMLElement & { selected: boolean }).selected = false
    await recommended.trigger('change')

    expect(home.feeds.hidden).toEqual(['latest', 'following'])
    expect((recommended.element as HTMLElement & { selected: boolean }).selected).toBe(true)
  })
})
