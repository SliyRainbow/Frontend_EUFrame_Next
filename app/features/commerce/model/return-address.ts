/**
 * 店铺的退货地址：店主同意退货退款时，买家照着它把商品寄回。
 *
 * <p>字段与收货地址同一套（后端都是 `Consignee`），长度上限也共用 shipping-address 里的常量。
 * 同意退货的那一刻后端把它快照进售后单，店主事后改地址不影响已经同意的售后。</p>
 */
import {
  ADDRESS_DETAIL_MAX_LENGTH,
  POSTAL_CODE_MAX_LENGTH,
  RECEIVER_NAME_MAX_LENGTH,
  RECEIVER_PHONE_MAX_LENGTH,
  REGION_MAX_LENGTH
} from './shipping-address'

export {
  ADDRESS_DETAIL_MAX_LENGTH,
  POSTAL_CODE_MAX_LENGTH,
  RECEIVER_NAME_MAX_LENGTH,
  RECEIVER_PHONE_MAX_LENGTH,
  REGION_MAX_LENGTH
}

export interface ReturnAddress {
  receiverName: string
  receiverPhone: string
  province: string
  city: string
  /** 直辖市与部分地区只有两级，可空。 */
  district: string | null
  detail: string
  postalCode: string | null
}

/** 必填项裁掉空白后都不为空才能保存（与后端同口径：粘贴带来的空格不算已填）。 */
export function isReturnAddressComplete(address: ReturnAddress): boolean {
  return Boolean(
    address.receiverName.trim()
    && address.receiverPhone.trim()
    && address.province.trim()
    && address.city.trim()
    && address.detail.trim()
  )
}

/** 提交前的整理：去首尾空白，选填项留空送 null（后端把空串与 null 视为同一件事，统一送 null 更直白）。 */
export function normalizeReturnAddress(address: ReturnAddress): ReturnAddress {
  return {
    receiverName: address.receiverName.trim(),
    receiverPhone: address.receiverPhone.trim(),
    province: address.province.trim(),
    city: address.city.trim(),
    district: address.district?.trim() || null,
    detail: address.detail.trim(),
    postalCode: address.postalCode?.trim() || null
  }
}
