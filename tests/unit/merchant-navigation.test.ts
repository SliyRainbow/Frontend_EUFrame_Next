/**
 * 商户平台导航给哪些入口。
 *
 * 一家店只由店主一个账号管理，没有角色裁剪：是商户就给全部入口，不是商户一个都不给。
 * 店铺被平台停用也照给——停用是各页收起写操作，不是把页面藏起来。
 */
import {
  MERCHANT_AFTER_SALE_BADGE_KEY,
  MERCHANT_PENDING_SHIPMENT_BADGE_KEY,
  merchantCommandCatalog,
  merchantNavigationGroups,
  navigationGroupsForMerchant,
  resolveMerchantBreadcrumbs
} from '../../app/config/merchantNavigation'
import zhCNBase from '../../app/i18n/locales/zh-CN'
import zhCNMerchant from '../../app/i18n/locales/zh-CN/merchant'
import enUSBase from '../../app/i18n/locales/en-US'
import enUSMerchant from '../../app/i18n/locales/en-US/merchant'

const zhCN = { ...zhCNBase, ...zhCNMerchant }
const enUS = { ...enUSBase, ...enUSMerchant }

function getMessage(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') return undefined
    return (current as Record<string, unknown>)[segment]
  }, source)
}

function flatRoutes(groups: ReturnType<typeof navigationGroupsForMerchant>) {
  return groups.flatMap(group => group.items.map(item => String(item.to)))
}

describe('navigationGroupsForMerchant', () => {
  it('店主看到全部入口', () => {
    const routes = flatRoutes(navigationGroupsForMerchant(true))

    expect(routes).toEqual(flatRoutes(merchantNavigationGroups))
    expect(routes).toContain('/merchant')
    expect(routes).toContain('/merchant/orders')
    expect(routes).toContain('/merchant/after-sales')
    expect(routes).toContain('/merchant/products')
    expect(routes).toContain('/merchant/evaluations')
    expect(routes).toContain('/merchant/finance')
    expect(routes).toContain('/merchant/settings')
    expect(routes).not.toContain('/')
  })

  it('不是商户时一个入口都不给', () => {
    expect(navigationGroupsForMerchant(false)).toEqual([])
  })

  it('资金在店铺分组里、排在店铺设置前面，用钱包图标', () => {
    const shop = merchantNavigationGroups.find(group => group.key === 'merchant-shop')
    const routes = shop?.items.map(item => item.to) ?? []
    expect(routes.indexOf('/merchant/finance')).toBeGreaterThanOrEqual(0)
    expect(routes.indexOf('/merchant/finance')).toBe(routes.indexOf('/merchant/settings') - 1)

    const finance = shop?.items.find(item => item.to === '/merchant/finance')
    expect(finance).toMatchObject({ key: 'merchant-finance', icon: 'i-lucide-wallet', labelKey: 'merchant.nav.items.finance' })
  })

  it('促销紧跟商品：限时折扣跟着商品走，满减在促销页', () => {
    const items = merchantNavigationGroups.flatMap(group => group.items)
    const products = items.findIndex(item => item.to === '/merchant/products')
    expect(items[products + 1]).toMatchObject({
      key: 'merchant-promotions', to: '/merchant/promotions', labelKey: 'merchant.nav.items.promotions'
    })
  })

  it('售后紧跟订单，各挂各的待办角标', () => {
    const items = merchantNavigationGroups.flatMap(group => group.items)
    const orders = items.findIndex(item => item.to === '/merchant/orders')
    expect(items[orders]?.badgeKey).toBe(MERCHANT_PENDING_SHIPMENT_BADGE_KEY)
    expect(items[orders + 1]?.to).toBe('/merchant/after-sales')
    expect(items[orders + 1]?.badgeKey).toBe(MERCHANT_AFTER_SALE_BADGE_KEY)
  })
})

describe('resolveMerchantBreadcrumbs & merchantCommandCatalog', () => {
  it('resolves hierarchical breadcrumbs for top-level and nested merchant routes', () => {
    expect(resolveMerchantBreadcrumbs('/merchant')).toEqual([
      { key: 'merchant-overview', labelKey: 'merchant.nav.groups.overview' },
      { key: 'merchant-dashboard', labelKey: 'merchant.nav.items.dashboard' }
    ])
    expect(resolveMerchantBreadcrumbs('/merchant/after-sales?status=REQUESTED')).toEqual([
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-after-sales', labelKey: 'merchant.nav.items.afterSales' }
    ])
    expect(resolveMerchantBreadcrumbs('/merchant/after-sales/42')).toEqual([
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-after-sales', labelKey: 'merchant.nav.items.afterSales', to: '/merchant/after-sales' },
      { key: 'merchant-after-sale-detail', labelKey: 'merchant.afterSales.detailTitle' }
    ])
    expect(resolveMerchantBreadcrumbs('/merchant/products/new')).toEqual([
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-products', labelKey: 'merchant.nav.items.products', to: '/merchant/products' },
      { key: 'merchant-product-create', labelKey: 'merchant.products.createTitle' }
    ])
    expect(resolveMerchantBreadcrumbs('/merchant/products/99/edit')).toEqual([
      { key: 'merchant-operations', labelKey: 'merchant.nav.groups.operations' },
      { key: 'merchant-products', labelKey: 'merchant.nav.items.products', to: '/merchant/products' },
      { key: 'merchant-product-edit', labelKey: 'merchant.products.editTitle' }
    ])
    expect(resolveMerchantBreadcrumbs('/merchant/settings#return-address')).toEqual([
      { key: 'merchant-shop', labelKey: 'merchant.nav.groups.shop' },
      { key: 'merchant-settings', labelKey: 'merchant.nav.items.settings' }
    ])
  })

  it('includes product creation in command catalog only when shop can trade and backs every key in both locales', () => {
    const activeEntries = merchantCommandCatalog({ canCreateProducts: true })
    const suspendedEntries = merchantCommandCatalog({ canCreateProducts: false })

    expect(activeEntries.map(entry => entry.to)).toContain('/merchant/products/new')
    expect(suspendedEntries.map(entry => entry.to)).not.toContain('/merchant/products/new')

    for (const entry of activeEntries) {
      for (const key of [entry.labelKey, entry.groupLabelKey, entry.descriptionKey]) {
        expect(getMessage(zhCN, key)).toEqual(expect.any(String))
        expect(getMessage(enUS, key)).toEqual(expect.any(String))
      }
      for (const field of entry.fields) {
        expect(getMessage(zhCN, field.labelKey)).toEqual(expect.any(String))
        expect(getMessage(enUS, field.labelKey)).toEqual(expect.any(String))
        if (field.helpKey) {
          expect(getMessage(zhCN, field.helpKey)).toEqual(expect.any(String))
          expect(getMessage(enUS, field.helpKey)).toEqual(expect.any(String))
        }
      }
    }
  })
})
