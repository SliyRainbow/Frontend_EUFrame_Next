type ReturnQuery = Record<string, string | null | undefined | (string | null)[]>

/**
 * 仅提取待查询的商户单号，不把回跳的金额、状态或签名当作入账依据。
 * 旧网关曾把 return_url 中的 & 留成 HTML 实体，浏览器因此收到 amp;payNo。
 */
export function rechargePayNoFromReturn(query: ReturnQuery): string | null {
  const candidates: string[] = []
  for (const [key, raw] of Object.entries(query)) {
    // 限于本接口已知参数名，不全局反转义 URL 或解码用户提交的参数值。
    const name = key.replace(/^(?:amp;){1,3}/, '')
    if (name !== 'payNo' && name !== 'out_trade_no') continue
    const values = Array.isArray(raw) ? raw : [raw]
    for (const value of values) {
      if (!value || !/^[A-Za-z0-9_-]{1,40}$/.test(value)) return null
      if (name === 'out_trade_no' && !value.startsWith('R')) return null
      candidates.push(value)
    }
  }
  // 有冲突的单号不猜其一；后端还会校验登录买家、网关金额及商户归属。
  const unique = [...new Set(candidates)]
  return unique.length === 1 ? unique[0]! : null
}
