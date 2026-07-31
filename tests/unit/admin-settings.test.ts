import { adminNavigationGroups, navigationGroupsForAdmin } from '../../app/config/admin-navigation'
import {
  adminSettingsCatalog,
  fieldsForAdminSettingsEntry,
  resolveAdminSettingsEntry
} from '../../app/config/admin-settings-catalog'
import { systemSettingsSchema } from '../../app/config/system-settings-schema'

function keys(groupIndex: number) {
  return adminNavigationGroups[groupIndex]?.items.map((item) => item.key)
}

describe('admin information architecture', () => {
  it('hides all system-configuration routes from ordinary administrators', () => {
    const groups = navigationGroupsForAdmin(false)
    const routes = groups.flatMap((group) => group.items.map((item) => String(item.to)))

    expect(routes.some((route) => route.startsWith('/admin/system/'))).toBe(false)
    expect(routes).toContain('/admin/users')
    expect(routes).toContain('/admin/content')
    expect(routes).toContain('/admin/growth')
  })

  it('keeps the full navigation for super administrators', () => {
    expect(navigationGroupsForAdmin(true)).toBe(adminNavigationGroups)
  })
  it('defines the approved five sidebar groups and entries', () => {
    expect(adminNavigationGroups.map((group) => group.key)).toEqual([
      'admin-overview',
      'admin-operations',
      'admin-rules-incentives',
      'admin-site-configuration',
      'admin-platform'
    ])
    expect(keys(0)).toEqual(['admin-dashboard'])
    expect(keys(1)).toEqual(['admin-users', 'admin-content', 'admin-setting-announcement'])
    expect(keys(2)).toEqual([
      'admin-setting-user-policy',
      'admin-setting-content-policy',
      'admin-setting-community-policy',
      'admin-growth',
      'admin-setting-mall-policy'
    ])
    expect(keys(3)).toEqual(['admin-setting-site-basics', 'admin-setting-feature-modules'])
    expect(keys(4)).toEqual([
      'admin-setting-storage',
      'admin-setting-mail',
      'admin-setting-third-party-login',
      'admin-setting-maintenance'
    ])
  })
})

describe('admin settings catalog', () => {
  it('is independent from schema ordering and preserves backend config keys', () => {
    expect(adminSettingsCatalog).toHaveLength(11)
    expect(adminSettingsCatalog.map((entry) => entry.configKey)).toEqual(expect.arrayContaining(
      systemSettingsSchema.map((section) => section.key)
    ))
  })

  it('resolves semantic and legacy config-key routes', () => {
    expect(resolveAdminSettingsEntry('site-basics')?.route).toBe('/admin/system/site-basics')
    expect(resolveAdminSettingsEntry('site_basic')?.id).toBe('site-basics')
    expect(resolveAdminSettingsEntry('mail_config')?.id).toBe('mail')
  })

  it('maps third-party login to the OAuth route and complete QQ field set', () => {
    const oauth = resolveAdminSettingsEntry('third-party-login')!

    expect(oauth.configKey).toBe('oauth_config')
    expect(oauth.route).toBe('/admin/system/third-party-login')
    expect(fieldsForAdminSettingsEntry(oauth).map((field) => field.key)).toEqual([
      'qqEnabled',
      'qqAppId',
      'qqAppKey',
      'qqRedirectUri'
    ])
  })

  it('splits announcement and maintenance fields while retaining one config key', () => {
    const announcement = resolveAdminSettingsEntry('announcement')!
    const maintenance = resolveAdminSettingsEntry('maintenance')!

    expect(announcement.configKey).toBe('announcement')
    expect(maintenance.configKey).toBe('announcement')
    expect(fieldsForAdminSettingsEntry(announcement).map((field) => field.key)).toEqual([
      'announcementEnabled',
      'announcementText',
      'announcementLevel'
    ])
    expect(fieldsForAdminSettingsEntry(maintenance).map((field) => field.key)).toEqual([
      'maintenanceMode',
      'maintenanceNotice'
    ])
  })
})
