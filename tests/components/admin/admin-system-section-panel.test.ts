import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import AdminSystemSectionPanel from '../../../app/components/admin/system/AdminSystemSectionPanel.vue'
import { adminSettingsCatalog, type AdminSettingsEntry } from '../../../app/config/adminSettingsCatalog'

const editorSpies = vi.hoisted(() => ({
  storageMounted: vi.fn<() => void>(),
  uploadPolicyMounted: vi.fn<() => void>(),
  mailMounted: vi.fn<() => void>(),
  quoteMounted: vi.fn<() => void>(),
  imageMounted: vi.fn<() => void>(),
  storageDirty: null as Ref<boolean> | null,
  uploadPolicyDirty: null as Ref<boolean> | null
}))

vi.mock('../../../app/components/admin/storage/StorageLocationManager.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'StorageLocationManager',
    setup(_, { expose }) {
      editorSpies.storageMounted()
      const isDirty = ref(false)
      editorSpies.storageDirty = isDirty
      expose({ isDirty })
      return () => h('div', { 'data-testid': 'async-storage-editor' }, 'StorageLocationManager')
    }
  })
}))

vi.mock('../../../app/components/admin/system/UploadPolicyEditor.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'UploadPolicyEditor',
    setup(_, { expose }) {
      editorSpies.uploadPolicyMounted()
      const isDirty = ref(false)
      editorSpies.uploadPolicyDirty = isDirty
      expose({ isDirty })
      return () => h('div', { 'data-testid': 'async-upload-policy-editor' }, 'UploadPolicyEditor')
    }
  })
}))

vi.mock('../../../app/components/admin/system/MailTestPanel.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'MailTestPanel',
    props: {
      defaultRecipient: { type: String, default: '' },
      dirty: { type: Boolean, default: false }
    },
    setup(props) {
      editorSpies.mailMounted()
      return () => h('div', {
        'data-testid': 'async-mail-test-panel',
        'data-recipient': props.defaultRecipient,
        'data-dirty': String(props.dirty)
      }, 'MailTestPanel')
    }
  })
}))

vi.mock('../../../app/components/admin/system/QuoteLibraryEditor.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'QuoteLibraryEditor',
    props: {
      modelValue: { type: Array, default: () => [] },
      disabled: { type: Boolean, default: false }
    },
    setup() {
      editorSpies.quoteMounted()
      return () => h('div', { 'data-testid': 'async-quote-library-editor' }, 'QuoteLibraryEditor')
    }
  })
}))

vi.mock('../../../app/components/admin/system/SettingsImageField.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'SettingsImageField',
    props: {
      modelValue: { type: String, default: '' },
      label: { type: String, default: '' },
      supportingText: { type: String, default: '' },
      testId: { type: String, default: '' },
      disabled: { type: Boolean, default: false }
    },
    setup(props) {
      editorSpies.imageMounted()
      return () => h('div', { 'data-testid': 'async-settings-image-field', 'data-field-id': props.testId })
    }
  })
}))

const adminSysMock = vi.hoisted(() => ({
  loadAll: vi.fn<() => Promise<void>>(async () => {}),
  save: vi.fn<() => Promise<boolean>>(async () => true),
  getSection: vi.fn<(key: string) => Record<string, unknown>>(() => ({})),
  hasSecret: vi.fn<() => boolean>(() => false),
  loaded: null as Ref<boolean> | null,
  pending: null as Ref<boolean> | null,
  error: null as Ref<unknown> | null
}))

vi.mock('../../../app/composables/admin/useAdminSystemConfig', () => ({
  useAdminSystemConfig: () => adminSysMock
}))

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAdministrator: computed(() => true),
    sessionKey: ref('admin-session')
  })
}))

const UnsavedChangesGuardStub = defineComponent({
  name: 'UnsavedChangesGuard',
  props: {
    dirty: { type: Boolean, default: false }
  },
  setup(props) {
    return () => h('div', { 'data-testid': 'unsaved-guard', 'data-dirty': String(props.dirty) })
  }
})

function entryById(id: string): AdminSettingsEntry {
  const entry = adminSettingsCatalog.find(item => item.id === id)
  if (!entry) throw new Error(`Missing catalog entry: ${id}`)
  return entry
}

function mountPanel(entry: AdminSettingsEntry) {
  return mount(AdminSystemSectionPanel, {
    props: { entry },
    global: {
      stubs: {
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
        NuxtLink: { props: ['to', 'custom'], template: '<a><slot :href="to" :navigate="() => {}" /></a>' },
        AdminSettingsRail: true,
        UnsavedChangesGuard: UnsavedChangesGuardStub,
        Teleport: true
      }
    }
  })
}

describe('AdminSystemSectionPanel lazy-loaded section editors', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    editorSpies.storageMounted.mockClear()
    editorSpies.uploadPolicyMounted.mockClear()
    editorSpies.mailMounted.mockClear()
    editorSpies.quoteMounted.mockClear()
    editorSpies.imageMounted.mockClear()
    editorSpies.storageDirty = null
    editorSpies.uploadPolicyDirty = null

    adminSysMock.loaded = ref(true)
    adminSysMock.pending = ref(false)
    adminSysMock.error = ref(null)
    adminSysMock.loadAll.mockClear()
    adminSysMock.getSection.mockReset()
    adminSysMock.getSection.mockReturnValue({})
  })

  it('keeps all five specialized editors out of static imports and uses defineAsyncComponent', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/system/AdminSystemSectionPanel.vue'),
      'utf8'
    )

    for (const { name, importPath } of [
      { name: 'StorageLocationManager.vue', importPath: '../storage/StorageLocationManager.vue' },
      { name: 'UploadPolicyEditor.vue', importPath: './UploadPolicyEditor.vue' },
      { name: 'MailTestPanel.vue', importPath: './MailTestPanel.vue' },
      { name: 'QuoteLibraryEditor.vue', importPath: './QuoteLibraryEditor.vue' },
      { name: 'SettingsImageField.vue', importPath: './SettingsImageField.vue' }
    ]) {
      expect(source, name).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${name.replace('.', '\\.')}`, 'm'))
      expect(source, name).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
  })

  it('does not mount any specialized editors on a standard section', async () => {
    const wrapper = mountPanel(entryById('announcement'))
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="settings-section-panel"]').exists()).toBe(true)
    expect(editorSpies.storageMounted).not.toHaveBeenCalled()
    expect(editorSpies.uploadPolicyMounted).not.toHaveBeenCalled()
    expect(editorSpies.mailMounted).not.toHaveBeenCalled()
    expect(editorSpies.quoteMounted).not.toHaveBeenCalled()
    expect(editorSpies.imageMounted).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('false')
    wrapper.unmount()
  })

  it('resolves StorageLocationManager on storage section and preserves isDirty tracking', async () => {
    const wrapper = mountPanel(entryById('storage'))
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="async-storage-editor"]').exists()).toBe(true)
    expect(editorSpies.storageMounted).toHaveBeenCalledTimes(1)
    expect(editorSpies.uploadPolicyMounted).not.toHaveBeenCalled()
    expect(editorSpies.mailMounted).not.toHaveBeenCalled()
    expect(editorSpies.quoteMounted).not.toHaveBeenCalled()
    expect(editorSpies.imageMounted).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('false')

    editorSpies.storageDirty!.value = true
    await nextTick()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('true')

    editorSpies.storageDirty!.value = false
    await nextTick()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('false')
    wrapper.unmount()
  })

  it('resolves UploadPolicyEditor on upload-policy section and preserves isDirty tracking', async () => {
    const wrapper = mountPanel(entryById('upload-policy'))
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="async-upload-policy-editor"]').exists()).toBe(true)
    expect(editorSpies.uploadPolicyMounted).toHaveBeenCalledTimes(1)
    expect(editorSpies.storageMounted).not.toHaveBeenCalled()
    expect(editorSpies.mailMounted).not.toHaveBeenCalled()
    expect(editorSpies.quoteMounted).not.toHaveBeenCalled()
    expect(editorSpies.imageMounted).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('false')

    editorSpies.uploadPolicyDirty!.value = true
    await nextTick()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('true')

    editorSpies.uploadPolicyDirty!.value = false
    await nextTick()
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('false')
    wrapper.unmount()
  })

  it('resolves MailTestPanel on mail section and forwards defaultRecipient and dirty state', async () => {
    adminSysMock.getSection.mockImplementation(key => (
      key === 'mail_config' ? { fromAddress: 'noreply@example.com' } : {}
    ))

    const wrapper = mountPanel(entryById('mail'))
    await flushPromises()
    await nextTick()

    const mailPanel = wrapper.get('[data-testid="async-mail-test-panel"]')
    expect(editorSpies.mailMounted).toHaveBeenCalledTimes(1)
    expect(editorSpies.storageMounted).not.toHaveBeenCalled()
    expect(editorSpies.uploadPolicyMounted).not.toHaveBeenCalled()
    expect(editorSpies.quoteMounted).not.toHaveBeenCalled()
    expect(editorSpies.imageMounted).not.toHaveBeenCalled()
    expect(mailPanel.attributes('data-recipient')).toBe('noreply@example.com')
    expect(mailPanel.attributes('data-dirty')).toBe('false')

    const fromInput = wrapper.get('[data-testid="field-fromAddress"]')
    ;(fromInput.element as HTMLInputElement).value = 'alerts@example.com'
    await fromInput.trigger('input')
    await nextTick()

    expect(mailPanel.attributes('data-recipient')).toBe('alerts@example.com')
    expect(mailPanel.attributes('data-dirty')).toBe('true')
    expect(wrapper.get('[data-testid="unsaved-guard"]').attributes('data-dirty')).toBe('true')
    wrapper.unmount()
  })

  it('resolves SettingsImageField on site-basics and QuoteLibraryEditor on site-quotes independently', async () => {
    const basicsWrapper = mountPanel(entryById('site-basics'))
    await flushPromises()
    await nextTick()

    expect(basicsWrapper.findAll('[data-testid="async-settings-image-field"]').length).toBeGreaterThan(0)
    expect(editorSpies.imageMounted).toHaveBeenCalled()
    expect(editorSpies.quoteMounted).not.toHaveBeenCalled()
    expect(editorSpies.storageMounted).not.toHaveBeenCalled()
    expect(editorSpies.uploadPolicyMounted).not.toHaveBeenCalled()
    expect(editorSpies.mailMounted).not.toHaveBeenCalled()
    basicsWrapper.unmount()

    editorSpies.imageMounted.mockClear()

    const quotesWrapper = mountPanel(entryById('site-quotes'))
    await flushPromises()
    await nextTick()

    expect(quotesWrapper.find('[data-testid="async-quote-library-editor"]').exists()).toBe(true)
    expect(editorSpies.quoteMounted).toHaveBeenCalledTimes(1)
    expect(editorSpies.imageMounted).not.toHaveBeenCalled()
    expect(editorSpies.storageMounted).not.toHaveBeenCalled()
    expect(editorSpies.uploadPolicyMounted).not.toHaveBeenCalled()
    expect(editorSpies.mailMounted).not.toHaveBeenCalled()
    quotesWrapper.unmount()
  })
})
