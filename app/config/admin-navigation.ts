import type { NavigationGroup } from '../types/layout'
import { adminSettingsCatalog } from './admin-settings-catalog'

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
      settingItem('announcement')
    ]
  },
  {
    key: 'admin-rules-incentives',
    labelKey: 'admin.nav.groups.rulesIncentives',
    items: [
      settingItem('user-policy'),
      settingItem('content-policy'),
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
export function navigationGroupsForAdmin(isSuperAdmin: boolean): NavigationGroup[] {
  if (isSuperAdmin) return adminNavigationGroups

  return adminNavigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !String(item.to).startsWith('/admin/system'))
    }))
    .filter((group) => group.items.length > 0)
}
