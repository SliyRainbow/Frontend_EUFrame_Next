import type { NavigationGroup } from '../types/layout'

/** 待发货角标的取数键；layout 用它把计数喂给侧栏（与后台举报角标同一机制）。 */
export const MERCHANT_PENDING_SHIPMENT_BADGE_KEY = 'merchant-pending-shipment'
/** 售后待办角标（待答复 + 待确认收到退货）的取数键。 */
export const MERCHANT_AFTER_SALE_BADGE_KEY = 'merchant-after-sale-todo'

/**
 * 商户平台的导航。
 *
 * 分组顺序即店主的日常动线：先看要处理的（工作台/订单/售后），再管在卖的（商品）与买家的反馈（评价），
 * 最后是店铺本身：资金（结算与提现）与不常动的店铺设置。
 */
export const merchantNavigationGroups: NavigationGroup[] = [
  {
    key: 'merchant-overview',
    labelKey: 'merchant.nav.groups.overview',
    items: [
      { key: 'merchant-dashboard', to: '/merchant', icon: 'i-lucide-layout-dashboard', labelKey: 'merchant.nav.items.dashboard' }
    ]
  },
  {
    key: 'merchant-operations',
    labelKey: 'merchant.nav.groups.operations',
    items: [
      {
        key: 'merchant-orders',
        to: '/merchant/orders',
        icon: 'i-lucide-receipt',
        labelKey: 'merchant.nav.items.orders',
        badgeKey: MERCHANT_PENDING_SHIPMENT_BADGE_KEY
      },
      // 售后紧跟订单：买家的钱在等着，48 小时不答复就视为同意
      {
        key: 'merchant-after-sales',
        to: '/merchant/after-sales',
        icon: 'i-lucide-undo-2',
        labelKey: 'merchant.nav.items.afterSales',
        badgeKey: MERCHANT_AFTER_SALE_BADGE_KEY
      },
      { key: 'merchant-products', to: '/merchant/products', icon: 'i-lucide-package', labelKey: 'merchant.nav.items.products' },
      { key: 'merchant-promotions', to: '/merchant/promotions', icon: 'i-lucide-badge-percent', labelKey: 'merchant.nav.items.promotions' },
      { key: 'merchant-evaluations', to: '/merchant/evaluations', icon: 'i-lucide-message-square-text', labelKey: 'merchant.nav.items.evaluations' }
    ]
  },
  {
    key: 'merchant-shop',
    labelKey: 'merchant.nav.groups.shop',
    items: [
      // 资金排在店铺设置前面：结算到手的钱要来这里提，比改店名常用
      { key: 'merchant-finance', to: '/merchant/finance', icon: 'i-lucide-wallet', labelKey: 'merchant.nav.items.finance' },
      { key: 'merchant-settings', to: '/merchant/settings', icon: 'i-lucide-store', labelKey: 'merchant.nav.items.settings' },
      { key: 'merchant-return', to: '/', icon: 'i-lucide-arrow-left', labelKey: 'merchant.nav.items.returnHome' }
    ]
  }
]

/**
 * 侧栏给哪些入口。
 *
 * <p>一家店只由店主一个账号管理，是商户就给全部入口。店铺被平台停用也照给：
 * 停用的店只读不写，由各页收起写操作，店主仍要能看订单、看商品。</p>
 */
export function navigationGroupsForMerchant(isMerchant: boolean): NavigationGroup[] {
  return isMerchant ? merchantNavigationGroups : []
}
