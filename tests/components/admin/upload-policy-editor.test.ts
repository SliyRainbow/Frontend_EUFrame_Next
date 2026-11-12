import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import UploadPolicyEditor from '../../../app/components/admin/system/UploadPolicyEditor.vue'
import type { AdminUploadCategory } from '../../../app/features/system/api/system-admin'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({
  fetchAdminUploadCategories: vi.fn(),
  fetchAdminSystemConfig: vi.fn(),
  saveAdminSystemConfig: vi.fn()
}))
const site = vi.hoisted(() => ({ refresh: vi.fn(), broadcast: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('../../../app/features/system/api/system-admin', () => api)
vi.mock('../../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ refresh: site.refresh, loaded: ref(true), error: ref(null) }),
  broadcastSiteSettingsChanged: site.broadcast
}))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const CATALOG: AdminUploadCategory[] = [
  { key: 'image', formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'], defaultMaxSizeMb: 25, ceilingMb: 1024 },
  { key: 'video', formats: ['mp4', 'webm'], defaultMaxSizeMb: 5120, ceilingMb: 20480 },
  { key: 'audio', formats: ['mp3', 'flac'], defaultMaxSizeMb: 1024, ceilingMb: 5120 },
  { key: 'subtitle', formats: ['vtt', 'srt', 'ttml'], defaultMaxSizeMb: 10, ceilingMb: 50 },
  { key: 'lyrics', formats: ['lrc', 'ttml', 'txt'], defaultMaxSizeMb: 10, ceilingMb: 50 },
  { key: 'archive', formats: ['zip', '7z', 'rar', 'apk'], defaultMaxSizeMb: 2048, ceilingMb: 20480 },
  { key: 'document', formats: ['pdf', 'txt'], defaultMaxSizeMb: 100, ceilingMb: 1024 },
  // An older catalog must not recreate an independent avatar/banner size control.
  { key: 'siteImage', formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'], defaultMaxSizeMb: 5, ceilingMb: 20 }
]
const FORMATS = [...new Set(CATALOG.flatMap(category => category.formats))]
const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

async function mountEditor(stored: Record<string, unknown> = {}) {
  api.fetchAdminUploadCategories.mockResolvedValue(CATALOG)
  api.fetchAdminSystemConfig.mockResolvedValue({ configKey: 'upload_policy', configValue: stored })
  const wrapper = mount(UploadPolicyEditor, { global })
  await flushPromises()
  return wrapper
}

function selectedFormats(wrapper: Awaited<ReturnType<typeof mountEditor>>): string[] {
  return wrapper.findAll('[data-testid^="upload-format-"]')
    .filter(chip => chip.attributes('selected') !== undefined)
    .map(chip => chip.attributes('label') ?? '')
}

async function setSize(wrapper: Awaited<ReturnType<typeof mountEditor>>, category: string, value: string) {
  const field = wrapper.get('[data-testid="upload-size-' + category + '"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function setMode(wrapper: Awaited<ReturnType<typeof mountEditor>>, value: string) {
  const field = wrapper.get('[data-testid="upload-mode"]')
  ;(field.element as HTMLSelectElement).value = value
  await field.trigger('change')
}

describe('UploadPolicyEditor', () => {
  beforeEach(() => {
    Object.values(api).forEach(mock => mock.mockReset())
    site.refresh.mockReset()
    site.broadcast.mockReset()
    feedback.success.mockReset()
    feedback.error.mockReset()
  })

  it('does not refresh public settings after a save from a previous account', async () => {
    let resolve!: () => void
    api.saveAdminSystemConfig.mockReturnValue(new Promise<void>(res => { resolve = res }))
    const wrapper = await mountEditor()
    await wrapper.get('form').trigger('submit')
    useAuthSession().invalidateSession()
    resolve()
    await flushPromises()
    expect(api.saveAdminSystemConfig.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(site.refresh).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('form').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows one global list and shared image size controls', async () => {
    const wrapper = await mountEditor({ extensionMode: 'ALLOWLIST', extensions: ['png', 'mp4'], imageMaxSizeMb: 30 })

    expect(wrapper.findAll('[data-testid="upload-mode"]')).toHaveLength(1)
    expect(selectedFormats(wrapper)).toEqual(['png', 'mp4'])
    expect(wrapper.get('[data-testid="upload-size-image"]').attributes('value')).toBe('30')
    expect(wrapper.find('[data-testid="upload-category-siteImage"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="upload-format-ttml"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="upload-category-image"]').text()).toContain('头像')
    expect(wrapper.get('[data-testid="upload-category-image"]').text()).toContain('Banner')
  })

  it('shows blocked formats separately from the effective allowed formats', async () => {
    const wrapper = await mountEditor({ extensionMode: 'BLOCKLIST', extensions: ['apk'] })

    expect(selectedFormats(wrapper)).toEqual(['apk'])
    expect(wrapper.get('[data-testid="upload-mode"]').attributes('value')).toBe('BLOCKLIST')
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).toContain('png')
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).toContain('zip')
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).not.toContain('apk')
  })

  it('preserves effective permissions when switching between allowlist and blocklist', async () => {
    const wrapper = await mountEditor({ extensionMode: 'ALLOWLIST', extensions: ['png', 'mp4'] })
    const allowed = wrapper.get('[data-testid="upload-allowed"]').text()

    await setMode(wrapper, 'BLOCKLIST')
    expect(selectedFormats(wrapper)).toEqual(FORMATS.filter(format => !['png', 'mp4'].includes(format)))
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).toBe(allowed)

    await setMode(wrapper, 'ALLOWLIST')
    expect(selectedFormats(wrapper)).toEqual(['png', 'mp4'])
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).toBe(allowed)
  })

  it('explains that an empty allowlist disables all new uploads', async () => {
    const wrapper = await mountEditor({ extensionMode: 'ALLOWLIST', extensions: [] })
    expect(wrapper.get('[data-testid="upload-closed"]').text()).toBe('白名单为空：全站将不能上传新文件。')
  })

  it('allows supported formats with an empty blocklist and closes uploads when all are blocked', async () => {
    const wrapper = await mountEditor({ extensionMode: 'BLOCKLIST', extensions: [] })
    expect(wrapper.find('[data-testid="upload-closed"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="upload-allowed"]').text()).toContain('apk')

    for (const format of FORMATS) await wrapper.get('[data-testid="upload-format-' + format + '"]').trigger('click')
    expect(wrapper.get('[data-testid="upload-closed"]').text()).toContain('全站将不能上传新文件')
  })

  it('resets an individual size without changing the global list', async () => {
    const wrapper = await mountEditor({ extensionMode: 'BLOCKLIST', extensions: ['apk'], imageMaxSizeMb: 1024 })
    await wrapper.get('[data-testid="upload-reset-image"]').trigger('click')

    expect(wrapper.get('[data-testid="upload-size-image"]').attributes('value')).toBe('25')
    expect(selectedFormats(wrapper)).toEqual(['apk'])
    expect(wrapper.get('[data-testid="upload-mode"]').attributes('value')).toBe('BLOCKLIST')
  })

  it('restores the default list and sizes together', async () => {
    const wrapper = await mountEditor({ extensionMode: 'BLOCKLIST', extensions: ['apk'], imageMaxSizeMb: 1024 })
    await wrapper.get('[data-testid="upload-reset-all"]').trigger('click')

    expect(selectedFormats(wrapper)).toEqual(FORMATS)
    expect(wrapper.get('[data-testid="upload-mode"]').attributes('value')).toBe('ALLOWLIST')
    expect(wrapper.get('[data-testid="upload-size-image"]').attributes('value')).toBe('25')
  })

  it('refuses image sizes above one GiB before saving', async () => {
    const wrapper = await mountEditor()
    await setSize(wrapper, 'image', '1025')

    expect(wrapper.get('[data-testid="upload-size-image"]').attributes('error-text')).toBe('请填写 1 到 1024 之间的整数')
    expect(wrapper.get('[data-testid="upload-policy-save"]').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit')
    expect(api.saveAdminSystemConfig).not.toHaveBeenCalled()
  })

  it('saves the global rule and independent sizes including one GiB images, then refreshes the public rules', async () => {
    api.saveAdminSystemConfig.mockResolvedValue(undefined)
    const wrapper = await mountEditor({ extensionMode: 'BLOCKLIST', extensions: ['apk'] })
    await setSize(wrapper, 'image', '1024')
    await setSize(wrapper, 'audio', '2048')
    await setSize(wrapper, 'archive', '10240')
    expect(wrapper.get('[data-testid="upload-size-image"]').attributes('supporting-text')).toBe('即 1 GB · 最多可设 1 GB')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.saveAdminSystemConfig).toHaveBeenCalledWith(expect.objectContaining({
      configKey: 'upload_policy',
      configValue: {
        extensionMode: 'BLOCKLIST', extensions: ['apk'],
        imageMaxSizeMb: 1024, videoMaxSizeMb: 5120, audioMaxSizeMb: 2048,
        subtitleMaxSizeMb: 10, lyricsMaxSizeMb: 10, archiveMaxSizeMb: 10240, documentMaxSizeMb: 100
      }
    }), expect.anything())
    expect(site.refresh).toHaveBeenCalled()
    expect(site.broadcast).toHaveBeenCalled()
    expect(feedback.success).toHaveBeenCalledWith('上传设置已保存')
  })

  it('offers a retry when the settings cannot be loaded', async () => {
    api.fetchAdminUploadCategories.mockRejectedValueOnce(new Error('offline'))
    api.fetchAdminSystemConfig.mockResolvedValue(null)
    const wrapper = mount(UploadPolicyEditor, { global })
    await flushPromises()

    expect(wrapper.text()).toContain('上传设置加载失败')
    expect(feedback.error).toHaveBeenCalled()
  })
})
