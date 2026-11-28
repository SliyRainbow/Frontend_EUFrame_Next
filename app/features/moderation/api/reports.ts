/**
 * 举报服务（跨域）。
 *
 * 后端契约（euframe-moderation ReportController）：
 *   POST /api/v1/moderation/reports  body: { targetType, targetId, reason, detail? }
 *
 * 作品、帖子、回复、评论、用户共用这一个端点——只换 targetType。
 * 幂等：同一举报人对同一目标的重复举报会被后端静默合并，不会报错。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

/** 与后端 ReportTargetType 枚举一一对应。 */
export type ReportTargetType = 'ARTICLE' | 'TOPIC' | 'REPLY' | 'COMMENT' | 'USER'

/** 与后端 SubmitReportUseCase.REASONS 白名单一致。 */
export type ReportReason = 'SPAM' | 'ABUSE' | 'ILLEGAL' | 'PORN' | 'OTHER'

export const REPORT_REASONS: ReportReason[] = ['SPAM', 'ABUSE', 'ILLEGAL', 'PORN', 'OTHER']

export interface ReportServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export async function submitReport(
  target: { targetType: ReportTargetType, targetId: ApiId },
  payload: { reason: ReportReason, detail?: string },
  options: ReportServiceOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<boolean>('/api/v1/moderation/reports', buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: {
        targetType: target.targetType,
        targetId: normalizeId(target.targetId, 'target id'),
        reason: payload.reason,
        detail: payload.detail?.trim() || undefined
      }
    })),
    'api.moderation.submitReport'
  )
}
