/** Stable RFC 9457 problem codes that require distinct client actions. */
export const ApiProblemCode = {
  /** 访问令牌过期：刷新协调器单飞刷新后重放原请求，不提示用户。 */
  ACCESS_EXPIRED: 'auth.access_expired',
  /** 刷新被拒（令牌重用或会话已撤销）：必须重新登录。 */
  REFRESH_REJECTED: 'auth.refresh_rejected',
  /** 内容分级受限：详情页渲染登录/申请通行证引导页，全局不弹 toast。 */
  RATING_RESTRICTED: 'content.rating_restricted',
  /** 全站评论功能已关闭：隐藏评论输入区并说明原因，不按权限不足处理。 */
  COMMENTS_CLOSED: 'interaction.comments_closed',
  /** 功能模块或内容分区已关闭。 */
  MODULE_DISABLED: 'system.module_disabled',
  /** 全站维护模式（超级管理员豁免）。 */
  MAINTENANCE_MODE: 'system.maintenance_mode',
  /** 双方存在屏蔽关系，无法建立关注。 */
  FOLLOW_BLOCKED: 'user.follow_blocked'
} as const

/**
 * 这个请求没有登录：没带有效凭据（401）、访问令牌过期又没能刷新（auth.access_expired）、刷新被拒（auth.refresh_rejected）。
 * 登录了但无权操作是 403，不算在内——两者后端分得清，前端也别混。
 */
export function isUnauthenticated(status: number): boolean {
  return status === 401
}
