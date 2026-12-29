/**
 * 收货地址簿。
 *
 * 钉住：默认地址徽标与「设为默认」的互斥显示、编辑已是默认的地址不会悄悄取消默认、
 * 删除走确认对话框、以及写操作后重拉（设默认会同时改动另一条地址的标记）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AddressesPage from '../../app/pages/account/addresses.vue'
import type { ShippingAddress } from '../../app/features/commerce/model/shippingAddress'

const addressApi = vi.hoisted(() => ({
  fetchMyAddresses: vi.fn(),
  createAddress: vi.fn(),
  updateAddress: vi.fn(),
  markAddressDefault: vi.fn(),
  deleteAddress: vi.fn()
}))
vi.mock('../../app/features/commerce/api/shippingAddress', () => addressApi)

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

/** 驱动 Material Web 文本框：与站内其它表单测试同一手法（见 admin-commerce-categories）。 */
function setFieldValue(wrapper: ReturnType<typeof mount>, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  return field.trigger('input')
}

/** 填满一份合法表单；个别用例再覆盖其中一项来验证校验。 */
async function fillRequiredFields(wrapper: ReturnType<typeof mount>) {
  await setFieldValue(wrapper, 'account-address-receiver-name', '阿绫')
  await setFieldValue(wrapper, 'account-address-receiver-phone', '13800000000')
  await setFieldValue(wrapper, 'account-address-province', '浙江省')
  await setFieldValue(wrapper, 'account-address-city', '杭州市')
  await setFieldValue(wrapper, 'account-address-detail', '文三路 100 号')
}

function address(overrides: Partial<ShippingAddress> = {}): ShippingAddress {
  return {
    id: '501',
    receiverName: '阿绫',
    receiverPhone: '13800000000',
    province: '浙江省',
    city: '杭州市',
    district: '西湖区',
    detail: '文三路 100 号',
    postalCode: '310012',
    defaultAddress: true,
    ...overrides
  }
}

describe('AccountAddressesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(addressApi)) mock.mockReset()
    addressApi.fetchMyAddresses.mockResolvedValue([address()])
  })

  it('shows the skeleton before the first load settles, not an empty state', () => {
    // 明明有地址却先说没有，比空白更糟
    const wrapper = mount(AddressesPage, { global })

    expect(wrapper.find('[data-testid="account-addresses-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-addresses-empty"]').exists()).toBe(false)
  })

  it('renders the address line and marks the default one', async () => {
    addressApi.fetchMyAddresses.mockResolvedValue([
      address(),
      address({ id: '502', receiverName: '赫星', defaultAddress: false })
    ])

    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-address-501"]').text()).toContain('浙江省杭州市西湖区文三路 100 号')
    // 默认那条只显示徽标，不显示「设为默认」；另一条反过来
    expect(wrapper.find('[data-testid="account-address-set-default-501"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-address-set-default-502"]').exists()).toBe(true)
  })

  it('shows an empty state once the load settles with nothing', async () => {
    addressApi.fetchMyAddresses.mockResolvedValue([])

    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-addresses-empty"]').exists()).toBe(true)
  })

  it('creates an address and reloads because defaults are cross-row state', async () => {
    addressApi.createAddress.mockResolvedValue(address({ id: '503' }))
    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-addresses-create"]').trigger('click')
    await fillRequiredFields(wrapper)
    await wrapper.get('[data-testid="account-address-dialog"] form').trigger('submit')
    await flushPromises()

    expect(addressApi.createAddress).toHaveBeenCalledWith(
      expect.objectContaining({ receiverName: '阿绫', province: '浙江省' }), expect.anything())
    // 设默认会同时改动另一条地址，就地拼会漏掉它
    expect(addressApi.fetchMyAddresses).toHaveBeenCalledTimes(2)
  })

  it('keeps the default flag when editing the default address', async () => {
    // 一编辑就把自己的默认地址弄没了是最容易踩的坑
    addressApi.updateAddress.mockResolvedValue(address())
    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-address-edit-501"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="account-address-dialog"] form').trigger('submit')
    await flushPromises()

    expect(addressApi.updateAddress).toHaveBeenCalledWith(
      '501', expect.objectContaining({ makeDefault: true }), expect.anything())
  })

  it('blank required fields keep the submit button disabled', async () => {
    const wrapper = mount(AddressesPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="account-addresses-create"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="account-address-submit"]').attributes('disabled')).toBeDefined()

    // 粘贴带来的首尾空格不算已填写（与后端同口径）
    await fillRequiredFields(wrapper)
    await setFieldValue(wrapper, 'account-address-receiver-name', '  ')

    expect(wrapper.get('[data-testid="account-address-submit"]').attributes('disabled')).toBeDefined()
  })

  it('deletes only after confirmation', async () => {
    addressApi.deleteAddress.mockResolvedValue(undefined)
    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-address-delete-501"]').trigger('click')
    await flushPromises()
    expect(addressApi.deleteAddress).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="account-address-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(addressApi.deleteAddress).toHaveBeenCalledWith('501', expect.anything())
  })

  it('sets another address as default through its own endpoint', async () => {
    addressApi.fetchMyAddresses.mockResolvedValue([
      address(),
      address({ id: '502', defaultAddress: false })
    ])
    addressApi.markAddressDefault.mockResolvedValue(address({ id: '502', defaultAddress: true }))
    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-address-set-default-502"]').trigger('click')
    await flushPromises()

    expect(addressApi.markAddressDefault).toHaveBeenCalledWith('502', expect.anything())
    expect(addressApi.fetchMyAddresses).toHaveBeenCalledTimes(2)
  })

  it('replaces the skeleton with LoadErrorState on initial load failure, guards retry while pending, and recovers', async () => {
    let resolveRetry!: (value: ShippingAddress[]) => void
    addressApi.fetchMyAddresses
      .mockRejectedValueOnce(new Error('network down'))
      .mockImplementationOnce(() => new Promise<ShippingAddress[]>((resolve) => { resolveRetry = resolve }))

    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-addresses-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-addresses-empty"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-addresses-error"]').exists()).toBe(true)

    const retry = wrapper.get('[data-testid="account-addresses-retry"]')
    await retry.trigger('click')
    expect(wrapper.get('[data-testid="account-addresses-retry"]').attributes('disabled')).toBeDefined()
    expect(addressApi.fetchMyAddresses).toHaveBeenCalledTimes(2)

    // Duplicate click while pending is ignored
    await wrapper.get('[data-testid="account-addresses-retry"]').trigger('click')
    expect(addressApi.fetchMyAddresses).toHaveBeenCalledTimes(2)

    resolveRetry([address()])
    await flushPromises()

    expect(wrapper.find('[data-testid="account-addresses-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-address-501"]').exists()).toBe(true)
  })

  it('keeps existing addresses visible with a compact LoadErrorState when a post-mutation refresh fails', async () => {
    addressApi.createAddress.mockResolvedValue(address({ id: '503' }))
    addressApi.fetchMyAddresses
      .mockResolvedValueOnce([address()])
      .mockRejectedValueOnce(new Error('refresh failed'))
      .mockResolvedValueOnce([address(), address({ id: '503', defaultAddress: false })])

    const wrapper = mount(AddressesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-addresses-create"]').trigger('click')
    await fillRequiredFields(wrapper)
    await wrapper.get('[data-testid="account-address-dialog"] form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="account-address-501"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-addresses-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="account-addresses-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="account-addresses-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-address-503"]').exists()).toBe(true)
  })
})
