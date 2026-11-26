import type { NavigationChild, NavigationGroup, NavigationItem } from '../types/layout'
import { adminSettingsCatalog } from './admin-settings-catalog'

/** 管理后台侧栏各待办队列的取数键；layout 汇总后统一注入 AppShell。 */
export const ADMIN_CONTENT_BADGE_KEY = 'admin-content-pending'
export const ADMIN_COMMENTS_BADGE_KEY = 'admin-comments-pending'
export const ADMIN_REPORTS_BADGE_KEY = 'admin-reports-open'
export const ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY = 'admin-merchant-applications-pending'
export const ADMIN_PRODUCTS_BADGE_KEY = 'admin-products-pending'
export const ADMIN_AFTER_SALES_BADGE_KEY = 'admin-after-sales-escalated'
export const ADMIN_REFUNDS_BADGE_KEY = 'admin-refunds-unknown'
export const ADMIN_WITHDRAWALS_BADGE_KEY = 'admin-withdrawals-requested'

/**
 * 谁能看到这一项。编辑（审核员）管站上的内容：作品审核、评论、分类与标签、论坛、举报、用户、公告、
 * 推荐效果、商品评价；商城经营、成长体系与各项设置只给管理员。
 *
 * <p>要与后端 SecurityConfig 的放行一致：导航多放一项，编辑点进去只会看到 403；
 * 少放一项，编辑只能靠手敲 URL。</p>
 */
export type AdminAudience = 'editor' | 'administrator'

export interface AdminNavigationItem extends NavigationItem {
  audience: AdminAudience
}

export interface AdminNavigationGroup extends NavigationGroup {
  items: AdminNavigationItem[]
}

const settingsById = Object.fromEntries(adminSettingsCatalog.map((entry) => [entry.id, entry]))

function setting(id: string) {
  const entry = settingsById[id]
  if (!entry) throw new Error(`Missing admin settings entry ${id}`)
  return entry
}

function settingItem(id: string, audience: AdminAudience): AdminNavigationItem {
  const entry = setting(id)
  return { key: `admin-setting-${id}`, to: entry.route, icon: entry.icon, labelKey: entry.labelKey, audience }
}

/**
 * 一个领域的设置收成一个可展开项，挂在该领域日常工作的最后：管的是什么，规则就放在它旁边，
 * 平时收起不占地方。标题直达第一项设置。
 */
function settingsItem(key: string, icon: string, labelKey: string, ids: string[]): AdminNavigationItem {
  const children: NavigationChild[] = ids.map((id) => {
    const entry = setting(id)
    return { key: `admin-setting-${id}`, to: entry.route, labelKey: entry.labelKey }
  })
  return { key, to: children[0]!.to, icon, labelKey, audience: 'administrator', children }
}

export const adminNavigationGroups: AdminNavigationGroup[] = [
  {
    key: 'admin-overview',
    labelKey: 'admin.nav.groups.overview',
    items: [
      { key: 'admin-dashboard', to: '/admin', icon: 'i-lucide-layout-dashboard', labelKey: 'admin.nav.items.dashboard', audience: 'editor' }
    ]
  },
  {
    // 一件作品从投稿、上线到下架，读者在它下面的评论，以及它挂在哪个分类、打了什么标签
    key: 'admin-content',
    labelKey: 'admin.nav.groups.content',
    items: [
      { key: 'admin-content', to: '/admin/content', icon: 'i-lucide-file-check', labelKey: 'admin.nav.items.content', audience: 'editor', badgeKey: ADMIN_CONTENT_BADGE_KEY },
      { key: 'admin-hero-picks', to: '/admin/content/picks', icon: 'i-lucide-award', labelKey: 'admin.nav.items.heroPicks', audience: 'editor' },
      { key: 'admin-comments', to: '/admin/comments', icon: 'i-lucide-message-square-text', labelKey: 'admin.nav.items.comments', audience: 'editor', badgeKey: ADMIN_COMMENTS_BADGE_KEY },
      { key: 'admin-documentation', to: '/admin/content/documents', icon: 'i-lucide-book-open-text', labelKey: 'documentation.title', audience: 'editor' },
      {
        key: 'admin-content-catalog',
        to: '/admin/content/taxonomy',
        icon: 'i-lucide-tags',
        labelKey: 'admin.nav.items.catalog',
        audience: 'editor',
        children: [
          { key: 'admin-content-taxonomy', to: '/admin/content/taxonomy', labelKey: 'admin.nav.items.taxonomy' },
          // 标签同义词与兴趣引导选项
          { key: 'admin-content-tags', to: '/admin/content/tags', labelKey: 'admin.nav.items.contentTags' }
        ]
      },
      settingsItem('admin-content-settings', 'i-lucide-file-cog', 'admin.nav.items.contentSettings',
        ['content-policy', 'upload-policy', 'download-policy'])
    ]
  },
  {
    // 人与人之间：论坛、举报、账号
    key: 'admin-community',
    labelKey: 'admin.nav.groups.community',
    items: [
      { key: 'admin-forum', to: '/admin/forum', icon: 'i-lucide-messages-square', labelKey: 'admin.nav.items.forum', audience: 'editor' },
      { key: 'admin-reports', to: '/admin/reports', icon: 'i-lucide-flag', labelKey: 'admin.nav.items.reports', audience: 'editor', badgeKey: ADMIN_REPORTS_BADGE_KEY },
      { key: 'admin-users', to: '/admin/users', icon: 'i-lucide-users', labelKey: 'admin.nav.items.users', audience: 'editor' },
      settingsItem('admin-community-settings', 'i-lucide-user-cog', 'admin.nav.items.communitySettings',
        ['community-policy', 'user-policy'])
    ]
  },
  {
    // 面向全站的运营：发公告、看推荐效果、调成长激励、经营系统商城
    key: 'admin-operations',
    labelKey: 'admin.nav.groups.operations',
    items: [
      settingItem('announcement', 'editor'),
      { key: 'admin-recommendation-metrics', to: '/admin/recommendation', icon: 'i-lucide-chart-column', labelKey: 'admin.nav.items.recommendationMetrics', audience: 'editor' },
      { key: 'admin-growth', to: '/admin/growth', icon: 'i-lucide-trending-up', labelKey: 'admin.nav.items.growth', audience: 'administrator' },
      // 系统商城（装扮、内容通行证套餐）由平台经营、定价关系到钱：只给管理员（后端同样只放行 ADMIN）
      { key: 'admin-decorations', to: '/admin/decorations', icon: 'i-lucide-sparkles', labelKey: 'admin.nav.items.decorations', audience: 'administrator' },
      { key: 'admin-content-pass-plans', to: '/admin/content-pass-plans', icon: 'i-lucide-badge-check', labelKey: 'admin.nav.items.contentPassPlans', audience: 'administrator' }
    ]
  },
  {
    // 商城经营只给管理员；商品评价是买家写的内容，编辑也管。
    // 先是店（入驻、店铺），再是货（商品、评价、分类），再是钱（订单、售后裁定、退款核对、提现打款）
    key: 'admin-commerce',
    labelKey: 'admin.nav.groups.commerce',
    items: [
      { key: 'admin-merchant-applications', to: '/admin/commerce/merchant-applications', icon: 'i-lucide-store', labelKey: 'admin.nav.items.merchantApplications', audience: 'administrator', badgeKey: ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY },
      { key: 'admin-merchants', to: '/admin/commerce/merchants', icon: 'i-lucide-building-2', labelKey: 'admin.nav.items.merchants', audience: 'administrator' },
      // 不随上架审核开关消失：开关关掉后待审队列会空，但强制下架、修改、删除照样要用
      { key: 'admin-products', to: '/admin/commerce/products', icon: 'i-lucide-package', labelKey: 'admin.nav.items.products', audience: 'administrator', badgeKey: ADMIN_PRODUCTS_BADGE_KEY },
      { key: 'admin-evaluations', to: '/admin/commerce/evaluations', icon: 'i-lucide-star', labelKey: 'admin.nav.items.evaluations', audience: 'editor' },
      { key: 'admin-product-categories', to: '/admin/commerce/categories', icon: 'i-lucide-folder-tree', labelKey: 'admin.nav.items.productCategories', audience: 'administrator' },
      // 订单里有买家的收货信息，售后与退款动的是钱：后端只放行 ADMIN
      { key: 'admin-orders', to: '/admin/commerce/orders', icon: 'i-lucide-receipt-text', labelKey: 'admin.nav.items.orders', audience: 'administrator' },
      { key: 'admin-after-sales', to: '/admin/commerce/after-sales', icon: 'i-lucide-scale', labelKey: 'admin.nav.items.afterSales', audience: 'administrator', badgeKey: ADMIN_AFTER_SALES_BADGE_KEY },
      { key: 'admin-refunds', to: '/admin/commerce/refunds', icon: 'i-lucide-hand-coins', labelKey: 'admin.nav.items.refunds', audience: 'administrator', badgeKey: ADMIN_REFUNDS_BADGE_KEY },
      // 给店铺人工打款：看的是收款账户明文、动的是店铺的钱，后端只放行 ADMIN
      { key: 'admin-withdrawals', to: '/admin/commerce/withdrawals', icon: 'i-lucide-banknote', labelKey: 'admin.nav.items.withdrawals', audience: 'administrator', badgeKey: ADMIN_WITHDRAWALS_BADGE_KEY },
      settingsItem('admin-commerce-settings', 'i-lucide-shopping-bag', 'admin.nav.items.commerceSettings',
        ['mall-policy', 'mall-payment'])
    ]
  },
  {
    key: 'admin-system',
    labelKey: 'admin.nav.groups.system',
    items: [
      settingsItem('admin-site-settings', 'i-lucide-globe', 'admin.nav.items.siteSettings',
        ['site-basics', 'site-quotes', 'feature-modules', 'maintenance']),
      settingsItem('admin-service-settings', 'i-lucide-plug', 'admin.nav.items.serviceSettings',
        ['storage', 'mail', 'third-party-login'])
    ]
  }
]

export function navigationGroupsForAdmin(isAdministrator: boolean): AdminNavigationGroup[] {
  if (isAdministrator) return adminNavigationGroups
  return adminNavigationGroups
    .map(group => ({ ...group, items: group.items.filter(item => item.audience === 'editor') }))
    .filter(group => group.items.length > 0)
}

/** 后台搜索的候选页面：一级项与二级项摊平，同一路由只留一条并保留对应图标。 */
export function adminNavigationPages(groups: AdminNavigationGroup[]): Array<{ key: string, to: string, labelKey: string, icon: string }> {
  const pages = groups.flatMap(group => group.items.flatMap(item => item.children?.length
    ? item.children.filter(child => child.labelKey).map((child) => {
        const settingId = child.key.startsWith('admin-setting-') ? child.key.slice('admin-setting-'.length) : ''
        return {
          key: child.key,
          to: child.to,
          labelKey: child.labelKey!,
          icon: settingsById[settingId]?.icon ?? item.icon
        }
      })
    : [{ key: item.key, to: item.to, labelKey: item.labelKey, icon: item.icon }]))
  return Array.from(new Map(pages.map(page => [page.to, page])).values())
}
