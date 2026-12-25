import type { NavigationGroup } from '../types/layout'

/** 待发货角标的取数键；layout 用它把计数喂给侧栏（与后台举报角标同一机制）。 */
export const MERCHANT_PENDING_SHIPMENT_BADGE_KEY = 'merchant-pending-shipment'
/** 售后待办角标（待答复 + 待确认收到退货）的取数键。 */
export const MERCHANT_AFTER_SALE_BADGE_KEY = 'merchant-after-sale-todo'

export interface MerchantBreadcrumbSegment {
  key: string
  labelKey: string
  to?: string
}

export interface MerchantCommandFieldSpec {
  key: string
  labelKey: string
  helpKey?: string
  /** 命中具体子功能（如退货地址、运费、待发货队列）时可直接带锚点或筛选跳转。 */
  to?: string
}

export interface MerchantCommandCatalogEntry {
  id: string
  to: string
  labelKey: string
  icon: string
  groupKey: string
  groupLabelKey: string
  descriptionKey: string
  fields: MerchantCommandFieldSpec[]
}

function cleanPath(to: string): string {
  return to.split(/[?#]/)[0] ?? to
}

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
        icon: 'i-lucide-heart-handshake',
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
      { key: 'merchant-settings', to: '/merchant/settings', icon: 'i-lucide-store', labelKey: 'merchant.nav.items.settings' }
    ]
  }
]

const MERCHANT_PAGE_SEARCH_SPECS: Record<string, { descriptionKey: string; fields: MerchantCommandFieldSpec[] }> = {
  'merchant-dashboard': {
    descriptionKey: 'merchant.dashboard.description',
    fields: [
      { key: 'paid', labelKey: 'merchant.dashboard.todo.paid', to: '/merchant/orders?status=PAID' },
      { key: 'shipped', labelKey: 'merchant.dashboard.todo.shipped', to: '/merchant/orders?status=SHIPPED' },
      { key: 'orderStatusChart', labelKey: 'merchant.dashboard.charts.orderStatusTitle' },
      { key: 'fundsChart', labelKey: 'merchant.dashboard.charts.fundsTitle' }
    ]
  },
  'merchant-orders': {
    descriptionKey: 'merchant.orders.description',
    fields: [
      { key: 'ship', labelKey: 'merchant.orders.shipDialog.title', helpKey: 'merchant.orders.shipDialog.hint', to: '/merchant/orders?status=PAID' },
      { key: 'carrier', labelKey: 'merchant.orders.shipDialog.carrier' },
      { key: 'trackingNo', labelKey: 'merchant.orders.shipDialog.trackingNo' },
      { key: 'pendingPayment', labelKey: 'merchant.orders.status.pending_payment', to: '/merchant/orders?status=PENDING_PAYMENT' },
      { key: 'fulfilled', labelKey: 'merchant.orders.status.fulfilled', to: '/merchant/orders?status=FULFILLED' }
    ]
  },
  'merchant-after-sales': {
    descriptionKey: 'merchant.afterSales.description',
    fields: [
      { key: 'requested', labelKey: 'merchant.afterSales.filters.requested', to: '/merchant/after-sales?status=REQUESTED' },
      { key: 'returnShipped', labelKey: 'merchant.afterSales.filters.return_shipped', to: '/merchant/after-sales?status=RETURN_SHIPPED' },
      { key: 'approve', labelKey: 'merchant.afterSales.approve.title' },
      { key: 'reject', labelKey: 'merchant.afterSales.reject.title' },
      { key: 'receive', labelKey: 'merchant.afterSales.receive.title' }
    ]
  },
  'merchant-products': {
    descriptionKey: 'merchant.products.description',
    fields: [
      { key: 'quickSku', labelKey: 'merchant.products.quickSku.title', helpKey: 'merchant.products.quickSku.hint' },
      { key: 'pricingAndSkus', labelKey: 'merchant.products.editor.sections.pricingAndSkus' },
      { key: 'gallery', labelKey: 'merchant.products.editor.gallery.title' },
      { key: 'stockQuantity', labelKey: 'merchant.products.fields.stockQuantity' },
      { key: 'listed', labelKey: 'merchant.products.status.listed' },
      { key: 'draft', labelKey: 'merchant.products.status.draft' }
    ]
  },
  'merchant-promotions': {
    descriptionKey: 'merchant.promotions.description',
    fields: [
      { key: 'spendDiscount', labelKey: 'merchant.promotions.spendDiscount.title', helpKey: 'merchant.promotions.spendDiscount.hint' },
      { key: 'productDiscount', labelKey: 'merchant.promotions.productDiscount.title', helpKey: 'merchant.promotions.productDiscount.hint' }
    ]
  },
  'merchant-evaluations': {
    descriptionKey: 'merchant.evaluations.description',
    fields: [
      { key: 'unreplied', labelKey: 'merchant.evaluations.filters.unreplied' },
      { key: 'replied', labelKey: 'merchant.evaluations.filters.replied' },
      { key: 'submitReply', labelKey: 'merchant.evaluations.submitReply' }
    ]
  },
  'merchant-finance': {
    descriptionKey: 'merchant.finance.description',
    fields: [
      { key: 'withdraw', labelKey: 'merchant.finance.withdraw.title', helpKey: 'merchant.finance.withdraw.hint' },
      { key: 'payoutAccount', labelKey: 'merchant.finance.account.title', helpKey: 'merchant.finance.account.hint' },
      { key: 'alipay', labelKey: 'merchant.finance.method.alipay' },
      { key: 'bankCard', labelKey: 'merchant.finance.method.bank_card' },
      { key: 'withdrawals', labelKey: 'merchant.finance.records.withdrawals' },
      { key: 'settlements', labelKey: 'merchant.finance.records.settlements' }
    ]
  },
  'merchant-settings': {
    descriptionKey: 'merchant.settings.description',
    fields: [
      { key: 'displayName', labelKey: 'merchant.settings.displayName' },
      { key: 'avatar', labelKey: 'merchant.settings.avatar.title', helpKey: 'merchant.settings.avatar.hint' },
      { key: 'shipping', labelKey: 'merchant.settings.shipping.title', helpKey: 'merchant.settings.shipping.hint', to: '/merchant/settings#shipping' },
      { key: 'returnAddress', labelKey: 'merchant.settings.returnAddress.title', helpKey: 'merchant.settings.returnAddress.hint', to: '/merchant/settings#return-address' }
    ]
  }
}

/**
 * 侧栏给哪些入口。
 *
 * <p>一家店只由店主一个账号管理，是商户就给全部入口。店铺被平台停用也照给：
 * 停用的店只读不写，由各页收起写操作，店主仍要能看订单、看商品。</p>
 */
export function navigationGroupsForMerchant(isMerchant: boolean): NavigationGroup[] {
  return isMerchant ? merchantNavigationGroups : []
}

/**
 * 构建商户后台全局命令检索（`Ctrl + K`）目录。
 * 正常经营态额外开放「新建商品」直达动作，停用态自动收起写操作入口。
 */
export function merchantCommandCatalog(options: { canCreateProducts?: boolean } = {}): MerchantCommandCatalogEntry[] {
  const canCreateProducts = options.canCreateProducts ?? true
  const entries: MerchantCommandCatalogEntry[] = []

  for (const group of merchantNavigationGroups) {
    for (const item of group.items) {
      const spec = MERCHANT_PAGE_SEARCH_SPECS[item.key]
      entries.push({
        id: item.key,
        to: item.to,
        labelKey: item.labelKey,
        icon: item.icon,
        groupKey: group.key,
        groupLabelKey: group.labelKey,
        descriptionKey: spec?.descriptionKey ?? 'merchant.dashboard.description',
        fields: spec?.fields ?? []
      })

      if (item.key === 'merchant-products' && canCreateProducts) {
        entries.push({
          id: 'merchant-product-create',
          to: '/merchant/products/new',
          labelKey: 'merchant.products.createTitle',
          icon: 'i-lucide-package-plus',
          groupKey: group.key,
          groupLabelKey: group.labelKey,
          descriptionKey: 'merchant.products.editor.createSubtitle',
          fields: [
            { key: 'singleMode', labelKey: 'merchant.products.editor.variants.singleMode' },
            { key: 'multipleMode', labelKey: 'merchant.products.editor.variants.multipleMode' },
            { key: 'submitListing', labelKey: 'merchant.products.editor.actions.submitListing' }
          ]
        })
      }
    }
  }

  return entries
}

/**
 * 根据当前商户后台路径推导顶栏动态面包屑，覆盖列表页及售后详情、新建商品、编辑商品等二级子页。
 */
export function resolveMerchantBreadcrumbs(path: string): MerchantBreadcrumbSegment[] {
  const normalized = cleanPath(path)
  if (normalized === '/merchant') {
    return [
      { key: 'merchant-overview', labelKey: 'merchant.nav.groups.overview' },
      { key: 'merchant-dashboard', labelKey: 'merchant.nav.items.dashboard' }
    ]
  }

  if (normalized.startsWith('/merchant/after-sales/') && normalized !== '/merchant/after-sales') {
    return [
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-after-sales', labelKey: 'merchant.nav.items.afterSales', to: '/merchant/after-sales' },
      { key: 'merchant-after-sale-detail', labelKey: 'merchant.afterSales.detailTitle' }
    ]
  }

  if (normalized === '/merchant/products/new') {
    return [
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-products', labelKey: 'merchant.nav.items.products', to: '/merchant/products' },
      { key: 'merchant-product-create', labelKey: 'merchant.products.createTitle' }
    ]
  }

  if (normalized.startsWith('/merchant/products/') && normalized !== '/merchant/products') {
    return [
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-products', labelKey: 'merchant.nav.items.products', to: '/merchant/products' },
      { key: 'merchant-product-edit', labelKey: 'merchant.products.editTitle' }
    ]
  }

  for (const group of merchantNavigationGroups) {
    for (const item of group.items) {
      const itemPath = cleanPath(item.to)
      if (itemPath !== '/merchant' && (normalized === itemPath || normalized.startsWith(`${itemPath}/`))) {
        return [
          { key: group.key, labelKey: group.labelKey },
          { key: item.key, labelKey: item.labelKey }
        ]
      }
    }
  }

  return [{ key: 'merchant-overview', labelKey: 'merchant.brand' }]
}
