import { useI18n, useRuntimeConfig } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import { buyAgainOrderLines, type BuyAgainResult } from '../../features/commerce/api/buyAgain'
import type { Order } from '../../features/commerce/model/order'

/**
 * 商城订单「再次购买」共用交互：逐行加购有效规格，并以统一 Toast 汇报成功/跳过数量及购物车快捷入口。
 *
 * <p>仅用于商城实物订单（SHOP）；内容通行证（CONTENT_PASS）走积分直购，不进入购物车。</p>
 */
export function useOrderBuyAgain() {
  const { t } = useI18n()
  const feedback = useFeedback()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  function notifyResult(result: BuyAgainResult) {
    if (result.addedCount > 0 && result.skippedCount === 0) {
      feedback.success({
        title: t('pages.orders.buyAgainAddedAll', { added: result.addedCount }),
        action: { label: t('pages.orders.goToCart'), to: '/market/cart' }
      })
      return
    }
    if (result.addedCount > 0 && result.skippedCount > 0) {
      feedback.warning({
        title: t('pages.orders.buyAgainPartial', { added: result.addedCount, skipped: result.skippedCount }),
        action: { label: t('pages.orders.goToCart'), to: '/market/cart' }
      })
      return
    }
    feedback.warning(t('pages.orders.buyAgainNoneAdded'))
  }

  async function reorder(order: Order, signal?: AbortSignal): Promise<BuyAgainResult> {
    return await buyAgainOrderLines(order.lines, { apiBase, signal })
  }

  return { reorder, notifyResult }
}
