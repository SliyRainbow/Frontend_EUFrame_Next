/**
 * 存储位置表单：媒体网关的域名、密钥编号与密钥跟着交付方式走，适配器那一组只列它自己的字段；
 * 换成不走网关的交付方式后，网关那一组收起，也不再发网关地址。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import StorageLocationManager from '../../../app/components/admin/storage/StorageLocationManager.vue'
import type { StorageAdapterField, StorageLocation } from '../../../app/features/system/api/storage-admin'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({
  fetchStorageAdapters: vi.fn(),
  fetchStorageDeliveryModes: vi.fn(),
  fetchStorageLocations: vi.fn(),
  saveStorageLocation: vi.fn(),
  testStorageLocation: vi.fn()
}))
vi.mock('../../../app/features/system/api/storage-admin', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/system/api/storage-admin')>()),
  ...api
}))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

function field(key: string, label: string, extra: Partial<StorageAdapterField> = {}): StorageAdapterField {
  return { key, label, type: 'TEXT', required: true, secret: false, locationBinding: false, defaultValue: '', help: '', ...extra }
}

const s3 = {
  providerKind: 's3',
  displayName: 'S3 兼容对象存储',
  description: '',
  deliveryModes: ['provider-presign', 'worker-gateway', 'application-stream'],
  readOnly: false,
  fields: [
    field('endpoint', 'Endpoint', { type: 'URL', locationBinding: true }),
    field('secretAccessKey', 'Secret Access Key', { type: 'PASSWORD', secret: true })
  ]
}

const gatewayFields = [
  field('workerGatewayAudience', 'Worker Audience'),
  field('workerGatewayKeyId', 'Worker Key ID', { defaultValue: 'k1' }),
  field('workerGatewayTokenSecret', 'Worker Token Secret', { type: 'PASSWORD', secret: true })
]

const location: StorageLocation = {
  locationCode: 'r2-primary',
  displayName: 'R2',
  providerKind: 's3',
  enabled: true,
  defaultUpload: true,
  deliveryMode: 'worker-gateway',
  deliveryBaseUrl: 'https://file.eqmemory.cn',
  settings: { endpoint: 'https://acct.r2.cloudflarestorage.com', workerGatewayAudience: 'file.eqmemory.cn', workerGatewayKeyId: 'k1' },
  configuredSecretKeys: ['secretAccessKey', 'workerGatewayTokenSecret'],
  referenced: true,
  updatedAt: '2026-10-13T00:00:00Z'
}

function fieldLabels(wrapper: VueWrapper, section: string) {
  return wrapper.get(`[data-testid="${section}"]`).findAll('md-outlined-text-field').map(input => input.attributes('label'))
}

describe('StorageLocationManager', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    Object.values(api).forEach(fn => fn.mockReset())
    api.fetchStorageAdapters.mockResolvedValue([s3])
    api.fetchStorageDeliveryModes.mockResolvedValue([
      { code: 'application-stream', fields: [] },
      { code: 'provider-presign', fields: [] },
      { code: 'worker-gateway', fields: gatewayFields }
    ])
    api.fetchStorageLocations.mockResolvedValue([location])
  })

  it('shows the gateway settings with the delivery mode rather than with the adapter', async () => {
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()

    expect(fieldLabels(wrapper, 'storage-adapter-settings')).toEqual(['Endpoint', 'Secret Access Key · 已配置'])
    const delivery = wrapper.get('[data-testid="storage-delivery-settings"]')
    expect(delivery.text()).toContain('媒体网关（Cloudflare Worker）')
    expect(fieldLabels(wrapper, 'storage-delivery-settings'))
      .toEqual(['网关地址', 'Worker Audience', 'Worker Key ID', 'Worker Token Secret · 已配置'])
    // 位置已被用到：决定文件放在哪的 Endpoint 锁住；网关设置不决定文件放在哪，照样能改
    // （测试环境里 Material 组件没注册，Vue 把 disabled 写成字符串特性）
    expect(wrapper.get('[data-testid="storage-adapter-settings"]').find('md-outlined-text-field').attributes('disabled')).toBe('true')
    expect(delivery.findAll('md-outlined-text-field').map(input => input.attributes('disabled'))).not.toContain('true')
  })

  it('stops sending the gateway address once the location leaves the gateway', async () => {
    api.saveStorageLocation.mockResolvedValue({ ...location, deliveryMode: 'provider-presign', deliveryBaseUrl: '' })
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()

    const select = wrapper.get('[data-testid="storage-delivery-mode"]')
    ;(select.element as HTMLElement & { value: string }).value = 'provider-presign'
    await select.trigger('change')
    expect(wrapper.find('[data-testid="storage-delivery-settings"]').exists()).toBe(false)

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.saveStorageLocation).toHaveBeenCalledWith(expect.objectContaining({
      locationCode: 'r2-primary',
      deliveryMode: 'provider-presign',
      deliveryBaseUrl: ''
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('fills in the default key version when a location starts using the gateway', async () => {
    api.fetchStorageLocations.mockResolvedValue([])
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()

    const select = wrapper.get('[data-testid="storage-delivery-mode"]')
    ;(select.element as HTMLElement & { value: string }).value = 'worker-gateway'
    await select.trigger('change')

    const keyId = wrapper.get('[data-testid="storage-delivery-settings"]').findAll('md-outlined-text-field')
      .find(input => input.attributes('label') === 'Worker Key ID')
    expect(keyId?.attributes('value')).toBe('k1')
  })

  it('keeps read-only locations distinguishable from upload destinations', async () => {
    api.fetchStorageAdapters.mockResolvedValue([s3, {
      providerKind: 'gateway-only', displayName: 'Gateway storage', description: '',
      deliveryModes: ['worker-gateway'], readOnly: true, fields: [field('bucket', 'Bucket')]
    }])
    api.fetchStorageLocations.mockResolvedValue([location, {
      ...location, locationCode: 'imported-files', displayName: 'Imported files',
      providerKind: 'gateway-only', defaultUpload: false
    }])
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()

    const imported = wrapper.get('[data-location-code="imported-files"]')
    expect(imported.text()).toContain('只读')
    expect(imported.text()).not.toContain('默认上传')
    await imported.trigger('click')
    expect(wrapper.get('[data-testid="storage-read-only-notice"]').text()).toContain('不接受新上传')
    expect(wrapper.get('[data-testid="storage-default-upload"]').attributes('disabled')).toBe('true')
    expect(wrapper.get('[data-testid="storage-provider"]').findAll('md-select-option').map(item => item.text()))
      .toEqual(['S3 兼容对象存储', 'Gateway storage'])
  })

  it('creates another destination without changing referenced files or copying secret values', async () => {
    api.saveStorageLocation.mockResolvedValue({ ...location, locationCode: 'next-bucket', defaultUpload: false })
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="storage-binding-notice"]').text()).toContain('Endpoint 不能直接修改')
    await wrapper.get('[data-testid="storage-create-from-current"]').trigger('click')
    expect(wrapper.find('[data-testid="storage-binding-notice"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="storage-provider"]').attributes('disabled')).toBe('false')

    const inputs = wrapper.findAll('md-outlined-text-field')
    async function input(label: string, value: string) {
      const target = inputs.find(item => item.attributes('label') === label)!
      ;(target.element as HTMLElement & { value: string }).value = value
      await target.trigger('input')
    }
    const endpoint = inputs.find(item => item.attributes('label') === 'Endpoint')!
    expect(endpoint.attributes('disabled')).toBe('false')
    expect(endpoint.attributes('value')).toBe(location.settings.endpoint)
    const secret = inputs.find(item => item.attributes('label') === 'Secret Access Key')!
    expect(secret.attributes('required')).toBe('true')
    expect(secret.attributes('value')).toBe('')
    await input('位置代码', 'next-bucket')
    await input('显示名称', 'Next bucket')
    await input('Endpoint', 'https://new.example.com')
    await input('Secret Access Key', 'new-test-key')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.saveStorageLocation).toHaveBeenCalledWith(expect.objectContaining({
      locationCode: 'next-bucket', displayName: 'Next bucket', providerKind: 's3', defaultUpload: false,
      settings: expect.objectContaining({ endpoint: 'https://new.example.com' }),
      secrets: { secretAccessKey: 'new-test-key' }
    }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(location.settings.endpoint).toBe('https://acct.r2.cloudflarestorage.com')
  })

  it('allows completing an imported connection without locking a field on the first keystroke', async () => {
    api.fetchStorageLocations.mockResolvedValue([{ ...location, settings: {}, configuredSecretKeys: [] }])
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()
    const endpoint = wrapper.get('[data-testid="storage-adapter-settings"]').find('md-outlined-text-field')
    expect(endpoint.attributes('disabled')).toBe('false')
    ;(endpoint.element as HTMLElement & { value: string }).value = 'https://storage.example.test'
    await endpoint.trigger('input')
    expect(endpoint.attributes('disabled')).toBe('false')
  })

  it('offers a retry after failed configuration reads and does not expose an empty save form', async () => {
    api.fetchStorageLocations.mockRejectedValueOnce(new Error('unavailable'))
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.get('[data-testid="storage-load-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(true)
    wrapper.unmount()
  })

  it('does not refresh or refill secrets after a saved request completes in a different account', async () => {
    let resolve!: (value: StorageLocation) => void
    api.saveStorageLocation.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = mount(StorageLocationManager, { global })
    await flushPromises()
    await wrapper.get('form').trigger('submit')
    useAuthSession().invalidateSession()
    resolve(location)
    await flushPromises()
    expect(api.saveStorageLocation.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(api.fetchStorageLocations).toHaveBeenCalledTimes(1)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-location-code="r2-primary"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
