/**
 * 论坛帖子净评分展示映射。
 *
 * 与帖子详情页左侧操作栏（ArticleActionRail）的加分（`i-mdi-triangle-outline`）和
 * 扣分（`i-mdi-triangle-down-outline`）动作按钮保持统一的视觉符号体系。
 */
export function forumScoreIcon(scoreTotal: number): string {
  return scoreTotal < 0 ? 'i-mdi-triangle-down-outline' : 'i-mdi-triangle-outline'
}

export function formatForumScore(scoreTotal: number): string {
  return scoreTotal > 0 ? `+${scoreTotal}` : String(scoreTotal)
}
