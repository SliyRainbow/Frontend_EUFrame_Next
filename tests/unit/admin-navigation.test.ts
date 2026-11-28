import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  adminNavigationGroups,
  adminNavigationPages,
  navigationGroupsForAdmin
} from '../../app/config/admin-navigation'
import { adminSettingsCatalog } from '../../app/config/admin-settings-catalog'
import zhCN from '../../app/i18n/locales/zh-CN'
import enUS from '../../app/i18n/locales/en-US'

function pageRoutes(groups: typeof adminNavigationGroups) {
  return adminNavigationPages(groups).map(page => page.to)
}

describe('navigationGroupsForAdmin', () => {
  it('管理员看到全部导航组与条目', () => {
    expect(navigationGroupsForAdmin(true)).toBe(adminNavigationGroups)
  })

  it('按领域分组：内容、社区、运营、商城各管各的，设置收在各自领域的最后', () => {
    expect(adminNavigationGroups.map(group => group.key)).toEqual([
      'admin-overview', 'admin-content', 'admin-community', 'admin-operations', 'admin-commerce', 'admin-system'
    ])
    const keys = (groupKey: string) => adminNavigationGroups.find(group => group.key === groupKey)!.items.map(item => item.key)
    expect(keys('admin-content')).toEqual(['admin-content', 'admin-hero-picks', 'admin-comments', 'admin-documentation', 'admin-content-catalog', 'admin-content-settings'])
    expect(keys('admin-community')).toEqual(['admin-forum', 'admin-reports', 'admin-users', 'admin-community-settings'])
    expect(keys('admin-operations')).toEqual([
      'admin-setting-announcement', 'admin-recommendation-metrics', 'admin-growth', 'admin-decorations',
      'admin-content-pass-plans'
    ])
    // 先是店（入驻、店铺），再是货（商品、评价、分类），再是钱（订单、售后裁定、退款核对、提现打款）
    expect(keys('admin-commerce')).toEqual([
      'admin-merchant-applications', 'admin-merchants', 'admin-products', 'admin-evaluations', 'admin-product-categories',
      'admin-orders', 'admin-after-sales', 'admin-refunds', 'admin-withdrawals', 'admin-commerce-settings'
    ])
    expect(keys('admin-system')).toEqual(['admin-site-settings', 'admin-service-settings'])
  })

  it('每一项设置都能从侧栏进入，且只出现一次', () => {
    const routes = pageRoutes(adminNavigationGroups)

    for (const entry of adminSettingsCatalog) expect(routes).toContain(entry.route)
    expect(new Set(routes).size).toBe(routes.length)
  })

  it('一组设置的标题直达它的第一项', () => {
    const site = adminNavigationGroups.flatMap(group => group.items).find(item => item.key === 'admin-site-settings')!

    expect(site.to).toBe('/admin/system/site-basics')
    expect(site.children?.map(child => child.to)).toEqual([
      '/admin/system/site-basics', '/admin/system/site-quotes', '/admin/system/feature-modules', '/admin/system/maintenance'
    ])
  })

  it('编辑看到站上内容层面的管理入口', () => {
    const routes = pageRoutes(navigationGroupsForAdmin(false))

    expect(routes).toEqual([
      '/admin',
      '/admin/content',
      '/admin/content/picks',
      '/admin/comments',
      '/admin/content/documents',
      '/admin/content/taxonomy',
      '/admin/content/tags',
      '/admin/forum',
      // 举报中心后端就是 EDITOR 级，导航不放行的话编辑处理举报只能靠手敲 URL
      '/admin/reports',
      '/admin/users',
      '/admin/system/announcement',
      '/admin/recommendation',
      // 商品评价是买家写的内容，/api/v1/admin/commerce/evaluations/** 放行 EDITOR
      '/admin/commerce/evaluations'
    ])
  })

  it('编辑看不到商城经营、成长体系与各项设置，也不留空组', () => {
    const groups = navigationGroupsForAdmin(false)
    const routes = pageRoutes(groups)

    expect(routes).not.toContain('/admin/growth')
    expect(routes).not.toContain('/admin/commerce/products')
    expect(routes).not.toContain('/admin/commerce/merchant-applications')
    expect(routes).not.toContain('/admin/commerce/categories')
    // 店铺处置、订单（含买家收货信息）、售后裁定、退款核对与提现打款（看收款账户明文）动的是店与钱：后端只放行 ADMIN
    for (const route of [
      '/admin/commerce/merchants', '/admin/commerce/orders', '/admin/commerce/after-sales', '/admin/commerce/refunds',
      '/admin/commerce/withdrawals'
    ]) {
      expect(routes).not.toContain(route)
    }
    expect(routes.filter(route => route.startsWith('/admin/system/'))).toEqual(['/admin/system/announcement'])
    expect(groups.map(group => group.key)).not.toContain('admin-system')
    expect(groups.every(group => group.items.length > 0)).toBe(true)
  })
})

describe('admin commerce navigation targets', () => {
  /** `/admin/commerce/orders` → pages/admin/commerce/orders.vue 或 orders/index.vue，任一存在即有页面可去。 */
  function pageExists(route: string): boolean {
    const base = join(process.cwd(), 'app/pages', route)
    return existsSync(`${base}.vue`) || existsSync(join(base, 'index.vue'))
  }

  function message(source: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce<unknown>((current, segment) =>
      current && typeof current === 'object' ? (current as Record<string, unknown>)[segment] : undefined, source)
  }

  it('提现打款紧跟退款核对，只给管理员', () => {
    const commerce = adminNavigationGroups.find(group => group.key === 'admin-commerce')!
    const item = commerce.items.find(entry => entry.key === 'admin-withdrawals')!

    expect(item).toMatchObject({
      to: '/admin/commerce/withdrawals', icon: 'i-lucide-banknote', labelKey: 'admin.nav.items.withdrawals', audience: 'administrator'
    })
    expect(commerce.items.indexOf(item)).toBe(commerce.items.findIndex(entry => entry.key === 'admin-refunds') + 1)
    expect(message(zhCN, item.labelKey)).toBe('提现打款')
  })

  it('每个商城入口都有页面、有中英两份文案', () => {
    const commerce = adminNavigationGroups.find(group => group.key === 'admin-commerce')!
    for (const item of commerce.items) {
      expect(message(zhCN, item.labelKey), item.labelKey).toEqual(expect.any(String))
      expect(message(enUS, item.labelKey), item.labelKey).toEqual(expect.any(String))
      if (!item.children) expect(pageExists(item.to), item.to).toBe(true)
    }
  })
})
