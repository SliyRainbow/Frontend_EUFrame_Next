/**
 * 收货地址簿的模型。
 *
 * <p>行政区划是省/市/区三项而不是一整串——前端本就是三级分别采集的，
 * 拆开让「按省统计」「对接快递面单」不必回头改数据结构。
 * district 可空：直辖市与部分地区确实只有两级。</p>
 */
export interface ShippingAddress {
  /** 站内 id 一律字符串：Long 超过 2^53 后 JSON number 会丢精度。 */
  id: string
  receiverName: string
  receiverPhone: string
  province: string
  city: string
  district: string | null
  detail: string
  postalCode: string | null
  defaultAddress: boolean
}

/** 新增/编辑地址的表单载荷。字段名与后端 AddressRequest 一一对应。 */
export interface ShippingAddressInput {
  receiverName: string
  receiverPhone: string
  province: string
  city: string
  district?: string | null
  detail: string
  postalCode?: string | null
  makeDefault: boolean
}

/** 长度上限，与后端 Consignee 的常量一致。 */
export const RECEIVER_NAME_MAX_LENGTH = 60
export const RECEIVER_PHONE_MAX_LENGTH = 30
export const REGION_MAX_LENGTH = 40
export const ADDRESS_DETAIL_MAX_LENGTH = 200
export const POSTAL_CODE_MAX_LENGTH = 12

/** 一个人能存的地址上限，与后端 ShippingAddressService.MAX_ADDRESSES_PER_USER 一致。 */
export const MAX_ADDRESSES_PER_USER = 20

/**
 * 面单上的一行地址：省市区详址。
 * 与后端 `Consignee.fullAddress()` 同一规则——空的区级不留多余空格。
 */
export function formatAddressLine(address: ShippingAddress): string {
  return `${address.province}${address.city}${address.district ?? ''}${address.detail}`
}

/** 表单是否可提交：必填项裁掉空白后都不为空（与后端同口径，粘贴的空格不算已填）。 */
export function isAddressInputComplete(input: ShippingAddressInput): boolean {
  return Boolean(
    input.receiverName.trim()
    && input.receiverPhone.trim()
    && input.province.trim()
    && input.city.trim()
    && input.detail.trim()
  )
}

/** 创建一份空白收货地址表单模型。 */
export function emptyShippingAddressInput(makeDefault = false): ShippingAddressInput {
  return {
    receiverName: '',
    receiverPhone: '',
    province: '',
    city: '',
    district: '',
    detail: '',
    postalCode: '',
    makeDefault
  }
}

/** 提交前规整可空字段：纯空白的区/县与邮编转为 null，与后端校验口径一致。 */
export function normalizeShippingAddressInput(input: ShippingAddressInput): ShippingAddressInput {
  return {
    ...input,
    district: input.district?.trim() || null,
    postalCode: input.postalCode?.trim() || null
  }
}

