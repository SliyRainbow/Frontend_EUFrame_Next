import type { NavigationItem } from '../types/layout'

/** 只有一页的菜单项：它的 key 就是 `/account/<segment>` 的路由段。 */
type SinglePageSection = 'wallet' | 'growth' | 'content-pass' | 'merchant'

/** 账户中心的页面，与 `/account/<segment>` 的路由段一一对应。 */
export type AccountPage = SinglePageSection | 'decorations' | 'theme' | 'decoration-shop' | 'orders' | 'after-sales' | 'history' | 'recommendation' | 'profile' | 'privacy' | 'security' | 'applications' | 'addresses'

/** 左栏的一项。相关的几页并成一项，进去以后在主区顶上用标签切换。 */
export type AccountSection = SinglePageSection | 'appearance' | 'orders' | 'browsing' | 'settings'

/** 左栏导航的呈现分区：资产由钱包卡直接承载，高频个人权益走 1×4 图标宫格，偏好与账号管理走列表。 */
export type AccountMenuGroup = 'wallet' | 'grid' | 'list'

/** 并成一项的几页里的一页。 */
export interface AccountSubPage {
  key: AccountPage
  to: string
  labelKey: string
}

/** 账户中心菜单项：key 收窄为 AccountSection，其余同站内通用导航项。 */
export interface AccountMenuItem extends NavigationItem {
  key: AccountSection
  group: AccountMenuGroup
  /** 1×4 图标宫格内的紧凑短文案键（移动端顶栏与分区标题仍用完整 labelKey） */
  shortLabelKey?: string
  /** 并成这一项的几页，第一页就是 to；只有一页的项不写 */
  pages?: readonly AccountSubPage[]
}

/**
 * 账户中心导航的唯一事实源。
 * 左栏钱包卡、1×4 图标宫格、下方管理列表、主区顶上的标签、路由高亮、移动端标题都由此派生——新增子页只改这一个数组。
 *
 * 左栏只放常用的几项：同一件事的几页并成一项（浏览与推荐、账号设置），不再一页占一行。
 */
export const ACCOUNT_MENU_ITEMS: readonly AccountMenuItem[] = [
  { key: 'wallet', group: 'wallet', to: '/account/wallet', icon: 'i-lucide-wallet', labelKey: 'account.menu.wallet' },
  { key: 'growth', group: 'grid', to: '/account/growth', icon: 'i-lucide-medal', labelKey: 'account.menu.growth' },
  // 内容权限：查看高级通行证状态、兑换或续期。
  {
    key: 'content-pass',
    group: 'grid',
    to: '/account/content-pass',
    icon: 'i-lucide-badge-check',
    labelKey: 'account.menu.contentPass',
    shortLabelKey: 'account.menu.contentPassShort'
  },
  // 自己的外观：装扮在这里穿戴、也在这里买（装扮商城是这一项的一个标签，不进站点侧栏）；
  // 主题是自己做的整站外观与布局，只给自己看
  {
    key: 'appearance',
    group: 'grid',
    to: '/account/decorations',
    icon: 'i-lucide-sparkles',
    labelKey: 'account.menu.appearance',
    shortLabelKey: 'account.menu.appearanceShort',
    pages: [
      { key: 'decorations', to: '/account/decorations', labelKey: 'account.tabs.decorations' },
      { key: 'theme', to: '/account/theme', labelKey: 'account.tabs.theme' },
      { key: 'decoration-shop', to: '/account/decoration-shop', labelKey: 'account.tabs.decorationShop' }
    ]
  },
  // 买家的订单与售后（退款、退货）：售后总是从某张订单发起的，两页并成一项；
  // 卖家侧的经营入口在独立的 /merchant 平台，不在这里
  {
    key: 'orders',
    group: 'grid',
    to: '/account/orders',
    icon: 'i-lucide-receipt',
    labelKey: 'account.menu.orders',
    shortLabelKey: 'account.menu.ordersShort',
    pages: [
      { key: 'orders', to: '/account/orders', labelKey: 'account.tabs.orders' },
      { key: 'after-sales', to: '/account/after-sales', labelKey: 'account.tabs.afterSales' }
    ]
  },
  // 浏览历史与推荐设置：记不记历史、要不要个性化，都在看得见这些数据的地方管
  {
    key: 'browsing',
    group: 'list',
    to: '/account/history',
    icon: 'i-lucide-history',
    labelKey: 'account.menu.browsing',
    pages: [
      { key: 'history', to: '/account/history', labelKey: 'account.tabs.history' },
      { key: 'recommendation', to: '/account/recommendation', labelKey: 'account.tabs.recommendation' }
    ]
  },
  // 账号本身的设置：资料、安全，以及下单用的收货地址（主流电商都放在账号设置里）
  {
    key: 'settings',
    group: 'list',
    to: '/account/profile',
    icon: 'i-lucide-user-cog',
    labelKey: 'account.menu.settings',
    pages: [
      { key: 'profile', to: '/account/profile', labelKey: 'account.tabs.profile' },
      { key: 'privacy', to: '/account/privacy', labelKey: 'account.tabs.privacy' },
      { key: 'security', to: '/account/security', labelKey: 'account.tabs.security' },
      { key: 'applications', to: '/account/applications', labelKey: 'developer.title' },
      { key: 'addresses', to: '/account/addresses', labelKey: 'account.tabs.addresses' }
    ]
  },
  // 入驻是"开通账号能力"，与钱包、成长值同级；开通之后怎么经营是 /merchant 平台的事。
  // 已是商户的人在这一页看到的是「进入商户中心」入口，而不是再来一份申请表。
  { key: 'merchant', group: 'list', to: '/account/merchant', icon: 'i-lucide-store', labelKey: 'account.menu.merchant' }
]

/** 钱包卡承载的资产主入口（同时也是访问 `/account` 或未知子路径时的回落项）。 */
export const ACCOUNT_WALLET_ITEM = ACCOUNT_MENU_ITEMS[0]!

/** 左栏中段 1×4 图标宫格导航项（高频个人权益与交易）。 */
export const ACCOUNT_GRID_ITEMS: readonly AccountMenuItem[] = ACCOUNT_MENU_ITEMS.filter(item => item.group === 'grid')

/** 左栏下段列表导航项（偏好与账号管理）。 */
export const ACCOUNT_LIST_ITEMS: readonly AccountMenuItem[] = ACCOUNT_MENU_ITEMS.filter(item => item.group === 'list')

/** 直接访问 `/account` 或未知子路径时高亮的一项：我的资产。 */
const DEFAULT_ACCOUNT_ITEM = ACCOUNT_WALLET_ITEM

/** `/account/<segment>/...` 里的 segment；内页（如 /account/recommendation/interests）归它所在的那一页。 */
export function accountRouteSegment(path: string): string {
  return path.split('/')[2] ?? ''
}

/** 这一项覆盖的路由段 */
function segmentsOf(item: AccountMenuItem): readonly string[] {
  return item.pages?.map(page => page.key) ?? [item.key]
}

/** 路由路径 → 高亮的菜单项；未匹配则回落到默认项。 */
export function resolveAccountMenuItem(
  path: string,
  items: readonly AccountMenuItem[] = ACCOUNT_MENU_ITEMS
): AccountMenuItem {
  const segment = accountRouteSegment(path)
  return items.find(item => segmentsOf(item).includes(segment)) ?? items[0] ?? DEFAULT_ACCOUNT_ITEM
}

/** 按站点功能模块开关动态裁剪个人中心导航项与合并子页，确保关闭子系统时不残留失效入口。 */
export function resolveVisibleAccountMenuItems(
  modules?: Partial<Record<string, boolean>>
): AccountMenuItem[] {
  const enabled = (key: string) => modules?.[key] !== false
  const marketOn = enabled('market')
  const passOn = enabled('contentPass')
  const decorationsOn = enabled('decorations')
  const themeOn = enabled('userTheme')

  const result: AccountMenuItem[] = []
  for (const item of ACCOUNT_MENU_ITEMS) {
    if (item.key === 'content-pass' && !passOn) continue
    if (item.key === 'merchant' && !marketOn) continue
    if (item.key === 'orders' && !marketOn && !passOn) continue

    if (!item.pages) {
      result.push(item)
      continue
    }

    const pages = item.pages.filter((page) => {
      if ((page.key === 'decorations' || page.key === 'decoration-shop') && !decorationsOn) return false
      if (page.key === 'theme' && !themeOn) return false
      if ((page.key === 'after-sales' || page.key === 'addresses') && !marketOn) return false
      return true
    })
    if (pages.length === 0) continue
    result.push({
      ...item,
      to: pages[0]!.to,
      pages: pages.length > 1 ? pages : undefined
    })
  }
  return result
}

/** 已经在这一项的某一页上（并成一项的，包括它的其它标签页）：点左栏不该把人从「账号安全」踢回「个人资料」。 */
export function isOnAccountMenuItem(item: AccountMenuItem, path: string): boolean {
  return item.pages?.some(page => page.to === path) ?? item.to === path
}
