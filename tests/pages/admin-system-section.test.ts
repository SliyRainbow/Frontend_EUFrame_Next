/**
 * 系统设置分组页（以邮件设置为例）。
 *
 * 钉住：有没保存的修改时测试邮件要等保存；密码这类只写不读的字段保存成功后清出输入框，
 * 和重新打开页面时一样，保存完马上就能发测试邮件；「重置」也不会把刚存的明文翻回来。
 */
import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import SettingsSectionPage from '../../app/pages/admin/system/[section].vue'

const sessionKey = ref('admin-a')

const api = vi.hoisted(() => ({ fetchAllAdminSystemConfigs: vi.fn(), saveAdminSystemConfig: vi.fn() }))
vi.mock('../../app/features/system/api/admin', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/system/api/admin')>()),
  ...api
}))

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const isAdministrator = ref(true)
  return { useAuthSession: () => ({ isAdministrator, sessionKey }) }
})

const site = vi.hoisted(() => ({ refresh: vi.fn(), broadcast: vi.fn() }))
vi.mock('../../app/composables/system/useSiteSettings', async () => {
  const { ref } = await import('vue')
  return {
    useSiteSettings: () => ({ refresh: site.refresh, loaded: ref(true), error: ref(null) }),
    broadcastSiteSettingsChanged: site.broadcast
  }
})

const mediaApi = vi.hoisted(() => ({ listMediaAssets: vi.fn() }))
vi.mock('../../app/features/media/api/assets', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/media/api/assets')>()),
  ...mediaApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// 页面 setup 里有顶层 await（无权访问时重定向），必须挂在 Suspense 下
const Host = defineComponent({
  components: { SettingsSectionPage },
  template: '<Suspense><SettingsSectionPage /></Suspense>'
})

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    MailTestPanel: {
      props: ['dirty', 'defaultRecipient'],
      template: '<div data-testid="mail-test-stub" :data-dirty="String(dirty)" />'
    }
  }
}

const savedMail = {
  mailEnabled: true,
  smtpHost: 'smtp.example.test',
  smtpPort: 465,
  smtpSecurity: 'SSL',
  smtpAuth: true,
  smtpUsername: 'support@example.test',
  // 后端回读时密钥总是空串
  smtpPassword: '',
  fromAddress: 'support@example.test',
  fromName: 'EYPA.Team',
  subjectPrefix: '[EquestriaMemory]',
  footerText: ''
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

function fieldValue(wrapper: ReturnType<typeof mount>, testid: string) {
  const element = wrapper.get(`[data-testid="${testid}"]`).element as HTMLElement & { value?: string }
  // Vue 给已有 value 属性的自定义元素写属性，没有的写 attribute
  return element.value ?? element.getAttribute('value')
}

describe('admin system settings section', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(api), ...Object.values(site)]) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ params: { section: 'mail' }, path: '/admin/system/mail' })
    api.fetchAllAdminSystemConfigs.mockResolvedValue([{ configKey: 'mail_config', configValue: { ...savedMail } }])
    api.saveAdminSystemConfig.mockResolvedValue(undefined)
    site.refresh.mockResolvedValue(undefined)
  })

  it('round-trips ordered recharge presets, a multiline notice and an explicitly empty list', async () => {
    setMockRoute({ params: { section: 'mall-payment' }, path: '/admin/system/mall-payment' })
    api.fetchAllAdminSystemConfigs.mockResolvedValue([{ configKey: 'mall_payment', configValue: {
      rechargePresetAmounts: ['80', '0.01'], rechargeNotice: 'test'
    } }])
    const wrapper = mount(Host, { global })
    await flushPromises()
    expect(fieldValue(wrapper, 'field-rechargePresetAmounts')).toBe('80, 0.01')
    await typeInto(wrapper, 'field-rechargePresetAmounts', '1，1.00')
    await wrapper.get('form').trigger('submit')
    expect(api.saveAdminSystemConfig).not.toHaveBeenCalled()
    await typeInto(wrapper, 'field-rechargePresetAmounts', '0.01，20, 80')
    await typeInto(wrapper, 'field-rechargeNotice', 'First line\nSecond line')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.saveAdminSystemConfig.mock.calls[0]?.[0].configValue).toMatchObject({
      rechargePresetAmounts: ['0.01', '20', '80'], rechargeNotice: 'First line\nSecond line'
    })
    expect(site.broadcast).toHaveBeenCalledOnce()
    await typeInto(wrapper, 'field-rechargePresetAmounts', '')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.saveAdminSystemConfig.mock.calls[1]?.[0].configValue.rechargePresetAmounts).toEqual([])
    wrapper.unmount()
  })

  it('blocks saving defaults after a failed load, then enables saving after retry', async () => {
    api.fetchAllAdminSystemConfigs.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(Host, { global })
    await flushPromises()
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="field-smtpHost"]').attributes('disabled')).toBe('true')
    expect(wrapper.get('[data-testid="settings-save"]').attributes('disabled')).toBe('true')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.saveAdminSystemConfig).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="settings-reload"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('fieldset').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="field-smtpHost"]').attributes('disabled')).toBe('false')
    expect(wrapper.get('[data-testid="settings-save"]').attributes('disabled')).toBe('false')
    expect(fieldValue(wrapper, 'field-smtpHost')).toBe('smtp.example.test')
    wrapper.unmount()
  })

  it('clears a secret draft on session change and discards an old save before broadcasting settings', async () => {
    let finish!: () => void
    api.saveAdminSystemConfig.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    const wrapper = mount(Host, { global })
    await flushPromises()
    await typeInto(wrapper, 'field-smtpPassword', 'private-password')
    await wrapper.get('form').trigger('submit')
    sessionKey.value = `${sessionKey.value}-next`
    await flushPromises()
    expect(fieldValue(wrapper, 'field-smtpPassword')).toBe('')
    finish()
    await flushPromises()
    expect(site.refresh).not.toHaveBeenCalled()
    expect(site.broadcast).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('clears a saved password from the form so the test mail can be sent right away', async () => {
    const wrapper = mount(Host, { global })
    await flushPromises()
    const dirty = () => wrapper.get('[data-testid="mail-test-stub"]').attributes('data-dirty')
    expect(dirty()).toBe('false')

    await typeInto(wrapper, 'field-smtpPassword', 'app-password')
    // 测试邮件用的是已保存的设置：改了没存就先别测
    expect(dirty()).toBe('true')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.saveAdminSystemConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        configKey: 'mail_config',
        configValue: expect.objectContaining({ smtpPassword: 'app-password', smtpHost: 'smtp.example.test' })
      }),
      expect.anything())
    expect(fieldValue(wrapper, 'field-smtpPassword')).toBe('')
    expect(dirty()).toBe('false')

    const reset = wrapper.findAll('md-outlined-button').find(button => button.text().includes('重置'))
    await reset!.trigger('click')
    expect(fieldValue(wrapper, 'field-smtpPassword')).toBe('')
    expect(fieldValue(wrapper, 'field-smtpHost')).toBe('smtp.example.test')
    expect(dirty()).toBe('false')
  })

  it('edits structured quotes, saves the library and refreshes public settings', async () => {
    setMockRoute({ params: { section: 'site-quotes' }, path: '/admin/system/site-quotes' })
    api.fetchAllAdminSystemConfigs.mockResolvedValue([{ configKey: 'site_quotes', configValue: { enabled: true, entries: [{ text: '原有句子', source: '出处' }] } }])
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.get('[data-testid="quote-add"]').trigger('click')
    await typeInto(wrapper, 'quote-text-1', '新增句子')
    await typeInto(wrapper, 'quote-source-1', '新的出处')
    await wrapper.get('[data-testid="quote-remove-0"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.saveAdminSystemConfig).toHaveBeenCalledWith(expect.objectContaining({
      configKey: 'site_quotes', configValue: { enabled: true, entries: [{ text: '新增句子', source: '新的出处' }] }
    }), expect.anything())
    expect(site.refresh).toHaveBeenCalledOnce()
    expect(site.broadcast).toHaveBeenCalledOnce()
  })

  it('rejects empty quotes before saving without altering the stored library', async () => {
    setMockRoute({ params: { section: 'site-quotes' }, path: '/admin/system/site-quotes' })
    api.fetchAllAdminSystemConfigs.mockResolvedValue([{ configKey: 'site_quotes', configValue: { enabled: false, entries: [] } }])
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.get('[data-testid="quote-add"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.saveAdminSystemConfig).not.toHaveBeenCalled()
    expect(feedback.error).toHaveBeenCalledWith(expect.stringContaining('请填写不重复的句子'))
  })

  it('displays encrypted secret status badge and updates it immediately upon saving a new secret', async () => {
    const wrapper = mount(Host, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="secret-status-smtpPassword"]').text()).toContain('尚未配置')

    await typeInto(wrapper, 'field-smtpPassword', 'new-secret-pass')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="secret-status-smtpPassword"]').text()).toContain('已加密保存')
    wrapper.unmount()
  })

  it('renders visual image upload fields, supports media library selection, and clears in one click', async () => {
    setMockRoute({ params: { section: 'site-basics' }, path: '/admin/system/site-basics' })
    api.fetchAllAdminSystemConfigs.mockResolvedValue([{
      configKey: 'site_basic',
      configValue: { siteName: 'EUFrameNext', logoUrl: '/logo.svg', authBannerUrl: '', ogImageUrl: '' }
    }])
    mediaApi.listMediaAssets.mockResolvedValue({
      items: [{
        id: '88',
        originalFilename: 'eqmemory-banner.webp',
        kind: 'IMAGE',
        mimeType: 'image/webp',
        byteSize: 40960,
        width: 1200,
        height: 630,
        durationMs: null,
        status: 'READY',
        createdAt: '2026-12-19T12:00:00Z',
        previewable: true
      }]
    })
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(fieldValue(wrapper, 'field-logoUrl')).toBe('/logo.svg')
    expect(wrapper.find('[data-testid="field-authBannerUrl-library"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="field-ogImageUrl-library"]').exists()).toBe(true)

    await wrapper.get('[data-testid="field-authBannerUrl-library"]').trigger('click')
    await flushPromises()
    // Wait for async MediaAssetLibraryDialog component & catalog load
    await vi.dynamicImportSettled()
    await flushPromises()

    const dialog = wrapper.findComponent({ name: 'MediaAssetLibraryDialog' })
    expect(dialog.exists()).toBe(true)
    dialog.vm.$emit('select', {
      id: '88',
      originalFilename: 'eqmemory-banner.webp',
      kind: 'IMAGE',
      mimeType: 'image/webp',
      byteSize: 40960,
      width: 1200,
      height: 630,
      durationMs: null,
      status: 'READY',
      createdAt: '2026-12-19T12:00:00Z',
      previewable: true
    })
    await flushPromises()
    expect(fieldValue(wrapper, 'field-authBannerUrl')).toBe('/api/v1/media/88/content')

    await wrapper.get('[data-testid="field-logoUrl-clear"]').trigger('click')
    await flushPromises()
    expect(fieldValue(wrapper, 'field-logoUrl')).toBe('')
    wrapper.unmount()
  })
})
