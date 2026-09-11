import type { SettingsSection } from './system-settings-schema'
import { systemSettingsSchema } from './system-settings-schema'

export interface AdminSettingsEntry {
  id: string
  configKey: string
  route: string
  icon: string
  labelKey: string
  descriptionKey: string
  fieldKeys?: string[]
}

const entries: AdminSettingsEntry[] = [
  catalogEntry('user-policy', 'user_policy'),
  catalogEntry('content-policy', 'content_policy'),
  catalogEntry('download-policy', 'download_policy'),
  catalogEntry('community-policy', 'community_policy'),
  catalogEntry('mall-policy', 'mall_policy'),
  catalogEntry('site-basics', 'site_basic'),
  catalogEntry('feature-modules', 'feature_modules'),
  {
    id: 'storage',
    configKey: 'storage_locations',
    route: '/admin/system/storage',
    icon: 'i-lucide-hard-drive',
    labelKey: 'admin.system.entries.storage.title',
    descriptionKey: 'admin.system.entries.storage.desc'
  },
  catalogEntry('mail', 'mail_config'),
  catalogEntry('third-party-login', 'oauth_config'),
  catalogEntry('announcement', 'announcement', ['announcementEnabled', 'announcementText', 'announcementLevel']),
  catalogEntry('maintenance', 'announcement', ['maintenanceMode', 'maintenanceNotice'])
]

function schemaSection(configKey: string): SettingsSection {
  const section = systemSettingsSchema.find((item) => item.key === configKey)
  if (!section) throw new Error(`Missing system settings schema for ${configKey}`)
  return section
}

function catalogEntry(id: string, configKey: string, fieldKeys?: string[]): AdminSettingsEntry {
  const section = schemaSection(configKey)
  return {
    id,
    configKey,
    route: `/admin/system/${id}`,
    icon: section.icon,
    labelKey: `admin.system.entries.${id}.title`,
    descriptionKey: `admin.system.entries.${id}.desc`,
    fieldKeys
  }
}

export const adminSettingsCatalog = entries

export function resolveAdminSettingsEntry(value: string): AdminSettingsEntry | undefined {
  return adminSettingsCatalog.find((entry) => entry.id === value)
    ?? adminSettingsCatalog.find((entry) => entry.configKey === value)
}

export function fieldsForAdminSettingsEntry(entry: AdminSettingsEntry) {
  const fields = schemaSection(entry.configKey).fields
  return entry.fieldKeys ? fields.filter((field) => entry.fieldKeys?.includes(field.key)) : fields
}
