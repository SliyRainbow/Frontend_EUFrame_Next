/**
 * 商户入驻申请的前端模型。
 *
 * <p>取值与后端 `MerchantApplicationStatus` 一一对应；后端的 CHECK 约束也是同一套，
 * 三处必须同时改，否则会出现界面显示不出来、或写入被数据库拒绝。</p>
 */
export type MerchantApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'

/**
 * 输入长度上限，与后端 `ShopProfile` 的常量及数据库列宽一致。
 *
 * 前端限制只是即时反馈，真正的把关在后端——绕过界面直接调接口时，
 * `ShopProfile` 仍会以可翻译的业务错误拒绝超长值。
 */
export const SHOP_NAME_MAX_LENGTH = 80
export const INTENDED_PRODUCTS_MAX_LENGTH = 1000

export interface MerchantApplication {
  id: string
  applicantUserId: string
  shopName: string
  intendedProducts: string
  /** 该行按哪一版入驻表单填写；extraFields 要按这个版本解释。 */
  formVersion: number
  extraFields: Record<string, unknown>
  status: MerchantApplicationStatus
  /** 驳回理由或通过备注；申请人可见。 */
  reviewNote: string | null
  reviewedAt: string | null
  merchantId: string | null
}

/** 终态：不再排队等审核，页面据此显示结论而不是"审核中"。 */
export function isClosed(status: MerchantApplicationStatus): boolean {
  return status !== 'PENDING'
}

/**
 * 是否允许再次提交。
 *
 * 驳回和撤回之后可以改好再来；待审中不行（后端有部分唯一索引兜底），
 * 已通过的更不行——那时该去商户后台而不是重新申请。
 */
export function canReapply(application: MerchantApplication | null): boolean {
  if (!application) return true
  return application.status === 'REJECTED' || application.status === 'WITHDRAWN'
}
