/**
 * 用户中心的「主题」页：没有主题时请他开始做；有主题时展示它、能暂停与继续（暂停时整站回到默认、设置留着）、
 * 能删（先确认）；能导出成文件、从文件导入——导入只进编辑器，保存之前不生效，认不出的文件不收。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks, useState } from '#imports'
import ThemePage from '../../app/pages/account/theme.vue'
import { useThemeEditor } from '../../app/composables/theme/useThemeEditor'
import { normalizeThemeSettings } from '../../app/features/theme/model/theme-settings'
import { themeFileOf } from '../../app/features/theme/model/theme-file'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ fetchMyTheme: vi.fn(), saveMyTheme: vi.fn(), resetMyTheme: vi.fn() }))
vi.mock('../../app/features/theme/api/theme', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/theme/api/theme')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const profile = vi.hoisted(() => ({ setTheme: vi.fn() }))
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({ useCurrentUserProfile: () => profile }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const SETTINGS = normalizeThemeSettings({ palette: { primary: '#2e7d32' }, font: 'SERIF', sidebar: { hidden: ['market'] } })

function stored(enabled: boolean) {
  return { enabled, settings: SETTINGS, updatedAt: '2026-10-05T08:00:00Z' }
}

async function mountPage(): Promise<VueWrapper> {
  const wrapper = mount(ThemePage, { global })
  await flushPromises()
  return wrapper
}

async function chooseFile(wrapper: VueWrapper, file: File) {
  const input = wrapper.get('[data-testid="account-theme-import-file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

describe('account theme page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const key of ['theme-draft', 'theme-editor-baseline']) useState(key).value = null
    useState('theme-editor-open').value = false
    useState('theme-editor-busy').value = false
    for (const spy of Object.values(api)) spy.mockReset()
    for (const spy of Object.values(feedback)) spy.mockReset()
    profile.setTheme.mockReset()
  })

  it('clears the private theme and ignores a late pause result after logout', async () => {
    api.fetchMyTheme.mockResolvedValue(stored(true))
    let resolve!: (value: ReturnType<typeof stored>) => void
    api.saveMyTheme.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = await mountPage()
    await wrapper.get('[data-testid="account-theme-toggle"]').trigger('click')
    useAuthSession().invalidateSession()
    expect(api.saveMyTheme.mock.calls[0]![1].signal.aborted).toBe(true)
    resolve(stored(false))
    await flushPromises()
    expect(profile.setTheme).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="account-theme-status"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('invites making a theme when there is none', async () => {
    api.fetchMyTheme.mockResolvedValue(null)
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="account-theme-empty"]').text()).toContain('还没有自己的主题')
    await wrapper.get('[data-testid="account-theme-create"]').trigger('click')
    await flushPromises()
    expect(useThemeEditor().open.value).toBe(true)
  })

  it('shows the theme in use and pauses it without losing the settings', async () => {
    api.fetchMyTheme.mockResolvedValue(stored(true))
    api.saveMyTheme.mockResolvedValue(stored(false))
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="account-theme-status"]').text()).toBe('使用中')
    expect(wrapper.get('[data-testid="theme-summary-layout"]').text()).toContain('藏起 1 个入口')

    await wrapper.get('[data-testid="account-theme-toggle"]').trigger('click')
    await flushPromises()

    expect(api.saveMyTheme).toHaveBeenCalledWith({ enabled: false, settings: SETTINGS }, expect.anything())
    expect(profile.setTheme).toHaveBeenCalledWith(null)
    expect(wrapper.get('[data-testid="account-theme-status"]').text()).toBe('已暂停')
  })

  it('resumes a paused theme', async () => {
    api.fetchMyTheme.mockResolvedValue(stored(false))
    api.saveMyTheme.mockResolvedValue(stored(true))
    const wrapper = await mountPage()

    await wrapper.get('[data-testid="account-theme-toggle"]').trigger('click')
    await flushPromises()

    expect(profile.setTheme).toHaveBeenCalledWith(SETTINGS)
  })

  it('deletes the theme only after confirming', async () => {
    api.fetchMyTheme.mockResolvedValue(stored(true))
    api.resetMyTheme.mockResolvedValue(undefined)
    const wrapper = await mountPage()

    await wrapper.get('[data-testid="account-theme-remove"]').trigger('click')
    expect(api.resetMyTheme).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="account-theme-remove-confirm"]').trigger('click')
    await flushPromises()

    expect(api.resetMyTheme).toHaveBeenCalled()
    expect(profile.setTheme).toHaveBeenCalledWith(null)
    expect(wrapper.find('[data-testid="account-theme-empty"]').exists()).toBe(true)
  })

  it('imports a theme file into the editor without saving it, and refuses anything else', async () => {
    api.fetchMyTheme.mockResolvedValue(null)
    const wrapper = await mountPage()

    await chooseFile(wrapper, new File(['{"hello":"world"}'], 'theme.json', { type: 'application/json' }))
    expect(feedback.error).toHaveBeenCalledWith('这不是一个能用的主题文件')
    expect(useThemeEditor().open.value).toBe(false)

    await chooseFile(wrapper, new File([themeFileOf(SETTINGS)], 'theme.json', { type: 'application/json' }))
    expect(useThemeEditor().open.value).toBe(true)
    expect(useThemeEditor().draft.value).toEqual(SETTINGS)
    expect(useThemeEditor().dirty.value).toBe(true)
    expect(api.saveMyTheme).not.toHaveBeenCalled()
    expect(feedback.info).toHaveBeenCalledWith('已导入到编辑器，确认无误后保存才会生效')
  })

  it('exports the theme as a file that imports back', async () => {
    api.fetchMyTheme.mockResolvedValue(stored(true))
    const blobs: Blob[] = []
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob as Blob)
      return 'blob:theme'
    })
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const wrapper = await mountPage()

    await wrapper.get('[data-testid="account-theme-export"]').trigger('click')

    expect(JSON.parse(await blobs[0]!.text())).toEqual({ format: 'euframe-theme', schemaVersion: 1, settings: SETTINGS })
    createObjectURL.mockRestore()
    revokeObjectURL.mockRestore()
  })
})
