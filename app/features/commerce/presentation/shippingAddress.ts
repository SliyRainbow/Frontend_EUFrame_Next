/**
 * 收货地址的展示辅助。
 *
 * <p>结算弹窗里的手机号打码（181****6959，与京东、淘宝一致）：确认订单只需要认出"是哪个地址"，
 * 不需要把完整号码摆在屏幕上——截图、投屏、身边有人时都用不着暴露它。完整号码在地址簿里仍然可见。</p>
 */
export function maskPhone(phone: string): string {
  const digits = phone.trim()
  // 太短的号码（座机分机、境外短号）打码后认不出来，原样显示
  if (digits.length < 7) return digits
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`
}
