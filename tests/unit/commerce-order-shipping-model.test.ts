/**
 * 订单与地址模型里的判定函数。
 *
 * 这些谓词是「按钮该不该亮」的唯一来源——页面各判一遍必然与后端分叉。
 * 它们钉的都是与后端状态机同口径的规则。
 */
import {
  canConfirmReceipt,
  canShip,
  formatShippingAddress,
  type Order,
  type OrderShipment,
  type OrderStatus
} from '../../app/features/commerce/model/order'
import {
  formatAddressLine,
  isAddressInputComplete,
  type ShippingAddress,
  type ShippingAddressInput
} from '../../app/features/commerce/model/shipping-address'

function shipment(overrides: Partial<OrderShipment> = {}): OrderShipment {
  return {
    receiverName: '阿绫',
    receiverPhone: '13800000000',
    province: '浙江省',
    city: '杭州市',
    district: '西湖区',
    detail: '文三路 100 号',
    postalCode: '310012',
    carrier: null,
    trackingNo: null,
    shippedAt: null,
    merchantNote: null,
    confirmedAt: null,
    ...overrides
  }
}

function order(status: OrderStatus, withShipment: boolean): Order {
  return {
    id: '42',
    orderNo: 'EU1',
    buyerUserId: '7',
    merchantId: '11',
    merchantName: '夜流的小铺', merchantAvatarUrl: null,
    status,
    paymentMethod: status === 'PENDING_PAYMENT' ? null : 'CASH',
    totalAmount: '39.90',
    totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: status === 'PENDING_PAYMENT' ? null : '2026-09-22T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-22T08:00:00Z',
    lines: [],
    shipment: withShipment ? shipment() : null
  }
}

describe('order shipping predicates', () => {
  it('canShip only for a paid order that carries its receiver snapshot', () => {
    expect(canShip(order('PAID', true))).toBe(true)
    // 还没付款不能发
    expect(canShip(order('PENDING_PAYMENT', true))).toBe(false)
    // V57 之前的老单没有收货信息，后端拒发（409 commerce.order.shipment_missing）
    expect(canShip(order('PAID', false))).toBe(false)
    // 发过一次就不在 PAID 了
    expect(canShip(order('SHIPPED', true))).toBe(false)
  })

  it('canConfirmReceipt only after the parcel is on its way', () => {
    expect(canConfirmReceipt(order('SHIPPED', true))).toBe(true)
    expect(canConfirmReceipt(order('PAID', true))).toBe(false)
    expect(canConfirmReceipt(order('FULFILLED', true))).toBe(false)
  })

  it('formatShippingAddress skips an absent district without leaving a gap', () => {
    expect(formatShippingAddress(shipment())).toBe('浙江省杭州市西湖区文三路 100 号')
    // 直辖市与部分地区只有两级
    expect(formatShippingAddress(shipment({ province: '北京市', city: '北京市', district: null, detail: '建国路 1 号' })))
      .toBe('北京市北京市建国路 1 号')
  })
})

describe('shipping address model', () => {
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

  function input(overrides: Partial<ShippingAddressInput> = {}): ShippingAddressInput {
    return {
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      detail: '文三路 100 号',
      postalCode: '310012',
      makeDefault: false,
      ...overrides
    }
  }

  it('formatAddressLine matches the backend Consignee.fullAddress rule', () => {
    expect(formatAddressLine(address())).toBe('浙江省杭州市西湖区文三路 100 号')
    expect(formatAddressLine(address({ district: null }))).toBe('浙江省杭州市文三路 100 号')
  })

  it('isAddressInputComplete trims before checking, matching the backend', () => {
    expect(isAddressInputComplete(input())).toBe(true)
    // 粘贴带来的首尾空格不该算作已填写
    expect(isAddressInputComplete(input({ receiverName: '   ' }))).toBe(false)
    expect(isAddressInputComplete(input({ detail: '  ' }))).toBe(false)
    // 区级与邮编可空
    expect(isAddressInputComplete(input({ district: null, postalCode: null }))).toBe(true)
  })
})
