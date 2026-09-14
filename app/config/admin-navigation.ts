import type { NavigationGroup } from '../types/layout'
import { adminSettingsCatalog } from './admin-settings-catalog'

/** 举报中心待处置角标的取数键；layout 用它把计数喂给侧栏。 */
export const ADMIN_REPORTS_BADGE_KEY = 'admin-reports-open'

const settingsById = Object.fromEntries(adminSettingsCatalog.map((entry) => [entry.id, entry]))

function settingItem(id: string) {
  const entry = settingsById[id]
  if (!entry) throw new Error(`Missing admin settings entry ${id}`)
  return {
    key: `admin-setting-${id}`,
    to: entry.route,
    icon: entry.icon,
    labelKey: entry.labelKey
  }
}

export const adminNavigationGroups: NavigationGroup[] = [
  {
    key: 'admin-overview',
    labelKey: 'admin.nav.groups.overview',
    items: [
      { key: 'admin-dashboard', to: '/admin', icon: 'i-lucide-layout-dashboard', labelKey: 'admin.nav.items.dashboard' }
    ]
  },
  {
    key: 'admin-operations',
    labelKey: 'admin.nav.groups.operations',
    items: [
      { key: 'admin-users', to: '/admin/users', icon: 'i-lucide-users', labelKey: 'admin.nav.items.users' },
      { key: 'admin-content', to: '/admin/content', icon: 'i-lucide-file-check', labelKey: 'admin.nav.items.content' },
      { key: 'admin-content-taxonomy', to: '/admin/content/taxonomy', icon: 'i-lucide-tags', labelKey: 'admin.nav.items.taxonomy' },
      { key: 'admin-forum', to: '/admin/forum', icon: 'i-lucide-messages-square', labelKey: 'admin.nav.items.forum' },
      { key: 'admin-reports', to: '/admin/reports', icon: 'i-lucide-flag', labelKey: 'admin.nav.items.reports', badgeKey: ADMIN_REPORTS_BADGE_KEY },
      settingItem('announcement')
    ]
  },
  {
    key: 'admin-rules-incentives',
    labelKey: 'admin.nav.groups.rulesIncentives',
    items: [
      settingItem('user-policy'),
      settingItem('content-policy'),
      settingItem('download-policy'),
      settingItem('community-policy'),
      { key: 'admin-growth', to: '/admin/growth', icon: 'i-lucide-trending-up', labelKey: 'admin.nav.items.growth' },
      settingItem('mall-policy')
    ]
  },
  {
    key: 'admin-site-configuration',
    labelKey: 'admin.nav.groups.siteConfiguration',
    items: [
      settingItem('site-basics'),
      settingItem('feature-modules')
    ]
  },
  {
    key: 'admin-platform',
    labelKey: 'admin.nav.groups.platform',
    items: [
      settingItem('storage'),
      settingItem('mail'),
      settingItem('third-party-login'),
      settingItem('maintenance')
    ]
  }
]
export function navigationGroupsForAdmin(isAdministrator: boolean): NavigationGroup[] {
  if (isAdministrator) return adminNavigationGroups
  const editorRoutes = new Set([
    '/admin',
    '/admin/users',
    '/admin/content',
    '/admin/content/taxonomy',
    '/admin/forum',
    // 举报中心后端就是 EDITOR 级（/api/admin/reports/** 与 AdminReportController），
    // 导航不放行的话审核员处理举报只能靠手敲 URL。
    '/admin/reports',
    '/admin/system/announcement'
  ])
  return adminNavigationGroups
    .map(group => ({ ...group, items: group.items.filter(item => editorRoutes.has(String(item.to))) }))
    .filter(group => group.items.length > 0)
}
