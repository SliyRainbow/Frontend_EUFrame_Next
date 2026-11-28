type ReturnQuery = Record<string, string | null | undefined | (string | null)[]>

/** 从回跳参数提取充值单号。支付结果由后端校验归属并向渠道查单确认。 */
export function rechargePayNoFromReturn(query: ReturnQuery): string | null {
  const site = query.payNo
  const gateway = query.out_trade_no
  if (gateway !== undefined && (typeof gateway !== 'string' || !gateway.startsWith('R') || (site !== undefined && gateway !== site))) {
    return null
  }
  const reference = site === undefined ? gateway : site
  return typeof reference === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(reference) ? reference : null
}
