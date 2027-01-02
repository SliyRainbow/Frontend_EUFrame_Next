import { ApiError, type ApiRequestOptions } from '../../../services/http'
import {
  fetchAdminCommercePage,
  postAdminCommerceAction,
  type AdminCommercePage
} from './adminApiHelpers'
import {
  mapAdminWithdrawal,
  mapWithdrawalPayout
} from './settlementMapping'
import type { AdminWithdrawal, WithdrawalPayout, WithdrawalStatus } from '../model/settlement'

/**
 * 管理端提现认领、打款登记与驳回接口客户端（仅管理员可调用）。
 *
 * `startWithdrawalPayout` 在读取收款账户明文的同时执行经办人认领锁定；收款账户明文仅保留在弹窗临时组件状态中，
 * 不写入 URL、全局存储或日志。响应统一经 `settlementMapping.ts` 归一化。
 */
export type AdminWithdrawalRequestOptions = ApiRequestOptions

export type AdminWithdrawalPage = AdminCommercePage<AdminWithdrawal>

const BASE_PATH = '/api/v1/admin/commerce/withdrawals'

/** 某一状态的提现，先申请的在前。排队等打款的是 REQUESTED；page 从 1 起，size 不超过 100。 */
export async function fetchAdminWithdrawals(
  params: { status: WithdrawalStatus, page: number, size: number },
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawalPage> {
  return fetchAdminCommercePage(
    BASE_PATH,
    { status: params.status, page: params.page, size: params.size },
    mapAdminWithdrawal,
    options,
    'api.commerce.fetchAdminWithdrawals'
  )
}

/**
 * 开始打款：认领这笔提现（店主不能再撤回），并给出去打款要用的户名与完整账号。没有请求体。
 * 同一位管理员再取一次是允许的（比如转账页关掉了）；别的管理员认领了的回 409 taken_by_other，
 * 已经办结的回 409 invalid_transition。
 */
export async function startWithdrawalPayout(
  withdrawalId: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<WithdrawalPayout> {
  return postAdminCommerceAction(
    BASE_PATH,
    withdrawalId,
    'payout',
    undefined,
    mapWithdrawalPayout,
    options,
    'api.commerce.startWithdrawalPayout'
  )
}

/**
 * 已经人工转账：登记打款流水号或备注（必填，至多 100 字），这笔提现办结为已打款，店主会收到通知。
 * 只有认领它的管理员能登记；还没开始打款就登记回 409 not_processing。
 */
export async function markWithdrawalPaid(
  withdrawalId: string,
  paymentReference: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawal> {
  return postAdminCommerceAction(
    BASE_PATH,
    withdrawalId,
    'paid',
    { paymentReference },
    mapAdminWithdrawal,
    options,
    'api.commerce.markWithdrawalPaid'
  )
}

/**
 * 驳回：原因必填（至多 300 字），写给店主看；钱回到可提现。
 * 还在排队的哪位管理员都能驳回；已经开始打款的，只有认领它的管理员能驳回。
 */
export async function rejectWithdrawal(
  withdrawalId: string,
  reason: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawal> {
  return postAdminCommerceAction(
    BASE_PATH,
    withdrawalId,
    'reject',
    { reason },
    mapAdminWithdrawal,
    options,
    'api.commerce.rejectWithdrawal'
  )
}

/**
 * 判断后台提现操作返回的错误是否代表当前页面快照已过期（已被其他管理员认领、已办结或记录不存在）。
 */
export function isAdminWithdrawalStale(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 409 || error.status === 404)
}
