import type { NavigationItem } from '../types/layout'

/** 账户中心 tab 标识，与 `/account/<segment>` 的路由段一一对应。 */
export type AccountTab = 'wallet' | 'profile' | 'security' | 'growth' | 'favorites'

/** 账户中心菜单项：key 收窄为 AccountTab，其余同站内通用导航项。 */
export interface AccountMenuItem extends NavigationItem {
  key: AccountTab
}

/**
 * 账户中心导航的唯一事实源。
 * 菜单渲染、路由高亮、移动端标题三处都由此派生——新增子页只改这一个数组。
 */
export const ACCOUNT_MENU_ITEMS: AccountMenuItem[] = [
  { key: 'wallet', to: '/account/wallet', icon: 'i-lucide-shield', labelKey: 'account.menu.wallet' },
  { key: 'profile', to: '/account/profile', icon: 'i-lucide-user', labelKey: 'account.menu.profile' },
  { key: 'security', to: '/account/security', icon: 'i-lucide-lock', labelKey: 'account.menu.security' },
  { key: 'growth', to: '/account/growth', icon: 'i-lucide-medal', labelKey: 'account.menu.growth' },
  { key: 'favorites', to: '/account/favorites', icon: 'i-lucide-star', labelKey: 'account.menu.favorites' }
]

/** 直接访问 `/account` 或未知子路径时的落点。 */
export const DEFAULT_ACCOUNT_TAB: AccountTab = 'wallet'

/** 路由路径 → 高亮 tab；取 `/account/<segment>`，未匹配则回落到默认项。 */
export function resolveAccountTab(path: string): AccountTab {
  const segment = path.split('/')[2] ?? ''
  return ACCOUNT_MENU_ITEMS.find(item => item.key === segment)?.key ?? DEFAULT_ACCOUNT_TAB
}

/** 高亮 tab → 菜单标题 i18n key；移动端子页顶栏用。 */
export function accountTabLabelKey(tab: AccountTab): string {
  return ACCOUNT_MENU_ITEMS.find(item => item.key === tab)?.labelKey ?? 'account.title'
}
