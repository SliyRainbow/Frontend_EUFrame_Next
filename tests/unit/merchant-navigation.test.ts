/**
 * 商户平台导航给哪些入口。
 *
 * 一家店只由店主一个账号管理，没有角色裁剪：是商户就给全部入口，不是商户一个都不给。
 * 店铺被平台停用也照给——停用是各页收起写操作，不是把页面藏起来。
 */
import {
  MERCHANT_AFTER_SALE_BADGE_KEY,
  MERCHANT_PENDING_SHIPMENT_BADGE_KEY,
  merchantNavigationGroups,
  navigationGroupsForMerchant
} from '../../app/config/merchant-navigation'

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
