import { onMounted, type Ref } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import { resolveErrorMessage } from '../../utils/error-message'
import { isArticleRatingRestrictedError } from '../../features/content/api/article-detail'

/**
 * 详情页首屏（SSR）加载失败时补一条 toast。
 *
 * 详情页不渲染独立的错误块——取不到数据就一直停在骨架屏，异常只通过 toast 告知用户。
 * 这套做法有个缺口必须堵上：客户端发起的请求失败由 plugins/http-errors.client.ts
 * 注册的全局错误钩子弹 toast，但 SSR 阶段的失败发生在服务端，那个钩子是 .client.ts，
 * 服务端压根没注册过——于是首屏挂掉时用户看到的是一个永远转不完的骨架屏，零提示。
 *
 * 只订阅 initialError（SSR 的那一次），不订阅合并后的 error：否则客户端失败会同时
 * 收到全局钩子和这里的两条文案不同的 toast。
 */
/**
 * resolveErrorMessage 在错误不带 messageKey 时会直接返回 Error.message，这对
 * 经过 unwrap 的 ApiError 没问题（unwrap 必定填 fallbackKey），但 SSR 阶段的
 * 原始网络异常（'socket hang up'、含 URL 的 fetch 报错）会照原样弹给用户。
 *
 * 所以这里只信两类错误自带的文案：
 *   - 带 messageKey：经 unwrap 的 ApiError，文案已是业务描述或可翻译的 key；
 *   - 带 statusCode：我们自己 createError 出来的，message 传进去时就本地化过。
 * 其余一律退回本页兜底文案。
 */
function detailFailureMessage(error: unknown, t: (key: string) => string, fallbackKey: string): string {
  const candidate = error as { messageKey?: unknown; statusCode?: unknown } | null
  const trustsOwnMessage = typeof candidate?.messageKey === 'string'
    || typeof candidate?.statusCode === 'number'
  return trustsOwnMessage ? resolveErrorMessage(error, t, fallbackKey) : t(fallbackKey)
}

export function useContentDetailFailureNotice(initialError: Ref<unknown>, i18nPrefix: string) {
  const feedback = useFeedback()
  const { t } = useI18n()

  onMounted(() => {
    const value = initialError.value
    if (!value) return
    // 分级受限走 ContentRatingGate 的引导界面，不是加载异常，不该弹 toast。
    if (isArticleRatingRestrictedError(value)) return
    feedback.error({ title: detailFailureMessage(value, t, `${i18nPrefix}.loadFailed`) })
  })
}
