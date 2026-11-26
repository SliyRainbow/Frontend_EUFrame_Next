/**
 * 需要客户端分支处理的业务码，与后端 `ApiBusinessCode` 一一对应。
 *
 * 分配规则：`<HTTP 状态码><两位序号>`。普通失败直接看 HTTP 状态码；
 * 只有客户端必须据此改变行为时才分配业务码。
 *
 * 永远用这里的常量判断业务状态，不要匹配错误文案——文案随语言和后端措辞变化。
 */
export const ApiBusinessCode = {
  /** 访问令牌过期：刷新协调器单飞刷新后重放原请求，不提示用户。 */
  ACCESS_EXPIRED: 40101,
  /** 刷新被拒（令牌重用或会话已撤销）：必须重新登录。 */
  REFRESH_REJECTED: 40102,
  /** 内容分级受限：详情页渲染登录/申请通行证引导页，全局不弹 toast。 */
  RATING_RESTRICTED: 40331,
  /** 全站评论功能已关闭：隐藏评论输入区并说明原因，不按权限不足处理。 */
  COMMENTS_CLOSED: 40332,
  /** 功能模块或内容分区已关闭。 */
  MODULE_DISABLED: 40333,
  /** 站点处于全站维护模式（超级管理员豁免）。 */
  MAINTENANCE_MODE: 50301
} as const

/**
 * 这个请求没有登录：没带有效凭据（401）、访问令牌过期又没能刷新（40101）、刷新被拒（40102）。
 * 登录了但无权操作是 403，不算在内——两者后端分得清，前端也别混。
 */
export function isUnauthenticated(code: number): boolean {
  return code === 401 || code === ApiBusinessCode.ACCESS_EXPIRED || code === ApiBusinessCode.REFRESH_REJECTED
}
