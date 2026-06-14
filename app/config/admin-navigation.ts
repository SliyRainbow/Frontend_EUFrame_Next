import type { NavigationChild, NavigationGroup } from '../types/layout'
import { systemSettingsSchema } from './system-settings-schema'

/**
 * 管理后台侧栏导航。
 *
 * 与公开侧栏 [navigation.ts](./navigation.ts) 平行存在——admin layout 注入这一份，
 * 公开 layout 注入默认那份；侧栏组件本身不感知差异。这样后续做权限隔离 / 子菜单
 * 都不会污染社区侧导航。
 *
 * 顺序按"使用频率 + 操作风险递增"排：仪表盘是首屏概览，最后两组是低频但破坏力最强的
 * 系统级配置，放在视觉末尾防误点。
 *
 * 「系统配置」的二级菜单直接由 system-settings-schema 派生：每个分组即一个子项，
 * 指向 /admin/system/<sectionKey>，复用 admin.system.sections.<key>.title 文案，
 * 新增设置分组只改 schema，无需再动这份导航。
 */
const systemConfigChildren: NavigationChild[] = systemSettingsSchema.map((section) => ({
  key: `admin-system-${section.key}`,
  to: `/admin/system/${section.key}`,
  labelKey: `admin.system.sections.${section.key}.title`
}))
export const adminNavigationGroups: NavigationGroup[] = [
  {
    key: 'admin-overview',
    labelKey: 'admin.nav.groups.overview',
    items: [
      { key: 'admin-dashboard', to: '/admin', icon: 'i-lucide-layout-dashboard', labelKey: 'admin.nav.items.dashboard' }
    ]
  },
  {
    key: 'admin-moderation',
    labelKey: 'admin.nav.groups.moderation',
    items: [
      { key: 'admin-users', to: '/admin/users', icon: 'i-lucide-users', labelKey: 'admin.nav.items.users' },
      { key: 'admin-content', to: '/admin/content', icon: 'i-lucide-file-check', labelKey: 'admin.nav.items.content' }
    ]
  },
  {
    key: 'admin-system',
    labelKey: 'admin.nav.groups.system',
    items: [
      { key: 'admin-growth', to: '/admin/growth', icon: 'i-lucide-trending-up', labelKey: 'admin.nav.items.growth' },
      { key: 'admin-system-config', to: '/admin/system', icon: 'i-lucide-settings', labelKey: 'admin.nav.items.system', children: systemConfigChildren }
    ]
  }
]
