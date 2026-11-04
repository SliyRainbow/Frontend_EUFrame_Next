import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import UploadPolicyEditor from '../../../app/components/admin/system/UploadPolicyEditor.vue'
import type { AdminUploadCategory } from '../../../app/services/admin/system'

const api = vi.hoisted(() => ({
  fetchAdminUploadCategories: vi.fn(),
  fetchAdminSystemConfig: vi.fn(),
  saveAdminSystemConfig: vi.fn()
}))
const site = vi.hoisted(() => ({ refresh: vi.fn(), broadcast: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('../../../app/services/admin/system', () => api)
vi.mock('../../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ refresh: site.refresh, loaded: ref(true), error: ref(null) }),
  broadcastSiteSettingsChanged: site.broadcast
}))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const CATALOG: AdminUploadCategory[] = [
  { key: 'image', formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'], defaultMaxSizeMb: 25, ceilingMb: 200 },
  { key: 'archive', formats: ['zip', '7z', 'rar', 'apk'], defaultMaxSizeMb: 2048, ceilingMb: 20480 },
  { key: 'siteImage', formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'], defaultMaxSizeMb: 5, ceilingMb: 20 }
]

const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

async function mountEditor(stored: Record<string, unknown> = {}) {
  api.fetchAdminUploadCategories.mockResolvedValue(CATALOG)
  api.fetchAdminSystemConfig.mockResolvedValue({ configKey: 'upload_policy', configValue: stored })
  const wrapper = mount(UploadPolicyEditor, { global })
  await flushPromises()
  return wrapper
}

function selectedFormats(wrapper: Awaited<ReturnType<typeof mountEditor>>, category: string): string[] {
  return wrapper.findAll(`[data-testid^="upload-format-${category}-"]`)
    .filter(chip => chip.attributes('selected') !== undefined)
    .map(chip => chip.attributes('label') ?? '')
}

async function setSize(wrapper: Awaited<ReturnType<typeof mountEditor>>, category: string, value: string) {
  const field = wrapper.get(`[data-testid="upload-size-${category}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('UploadPolicyEditor', () => {
  beforeEach(() => {
    Object.values(api).forEach(mock => mock.mockReset())
    site.refresh.mockReset()
    site.broadcast.mockReset()
    feedback.success.mockReset()
    feedback.error.mockReset()
  })

  it('shows the stored rules and falls back to the defaults for categories nobody configured', async () => {
    const wrapper = await mountEditor({ imageExtensions: ['png', 'svg'], imageMaxSizeMb: 30 })

    expect(selectedFormats(wrapper, 'image')).toEqual(['png'])
    expect((wrapper.get('[data-testid="upload-size-image"]').element as HTMLInputElement).getAttribute('value')).toBe('30')
    expect(selectedFormats(wrapper, 'archive')).toEqual(['zip', '7z', 'rar', 'apk'])
    expect(wrapper.get('[data-testid="upload-category-archive"]').text()).toContain('游戏作品的资源文件')
  })

  it('warns when a category is closed and restores a category to its defaults', async () => {
    const wrapper = await mountEditor({ archiveExtensions: ['zip'] })

    await wrapper.get('[data-testid="upload-format-archive-zip"]').trigger('click')
    expect(selectedFormats(wrapper, 'archive')).toEqual([])
    expect(wrapper.get('[data-testid="upload-closed-archive"]').text()).toBe('没有勾选任何格式：这一类文件将不能上传。')

    await wrapper.get('[data-testid="upload-reset-archive"]').trigger('click')
    expect(selectedFormats(wrapper, 'archive')).toEqual(['zip', '7z', 'rar', 'apk'])
  })

  it('refuses sizes outside the ceiling before saving', async () => {
    const wrapper = await mountEditor()

    await setSize(wrapper, 'siteImage', '21')

    expect(wrapper.get('[data-testid="upload-size-siteImage"]').attributes('error-text')).toBe('请填写 1 到 20 之间的整数')
    expect(wrapper.get('[data-testid="upload-policy-save"]').attributes('disabled')).toBeDefined()
  })

  it('saves every category, then refreshes the public settings so upload forms follow at once', async () => {
    api.saveAdminSystemConfig.mockResolvedValue(undefined)
    const wrapper = await mountEditor()

    await wrapper.get('[data-testid="upload-format-image-gif"]').trigger('click')
    await setSize(wrapper, 'archive', '4096')
    expect(wrapper.get('[data-testid="upload-size-archive"]').attributes('supporting-text')).toBe('即 4 GB · 最多可设 20 GB')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.saveAdminSystemConfig).toHaveBeenCalledWith(expect.objectContaining({
      configKey: 'upload_policy',
      configValue: {
        imageExtensions: ['jpg', 'jpeg', 'png', 'webp'], imageMaxSizeMb: 25,
        archiveExtensions: ['zip', '7z', 'rar', 'apk'], archiveMaxSizeMb: 4096,
        siteImageExtensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'], siteImageMaxSizeMb: 5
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
