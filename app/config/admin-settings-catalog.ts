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
  {
    // 按文件类型的格式与大小，自有编辑器（UploadPolicyEditor），不走 schema 表单
    id: 'upload-policy',
    configKey: 'upload_policy',
    route: '/admin/system/upload-policy',
    icon: 'i-lucide-upload',
    labelKey: 'admin.system.entries.upload-policy.title',
    descriptionKey: 'admin.system.entries.upload-policy.desc'
  },
  catalogEntry('community-policy', 'community_policy'),
  catalogEntry('mall-policy', 'mall_policy'),
  catalogEntry('mall-payment', 'mall_payment'),
  catalogEntry('site-basics', 'site_basic'),
  catalogEntry('site-quotes', 'site_quotes'),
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

/** 编辑能改的设置只有公告；后端 AdminSystemController 同样只放行编辑写公告的三个字段。 */
const EDITOR_SETTINGS = new Set(['announcement'])

export function canEditAdminSetting(entry: AdminSettingsEntry, isAdministrator: boolean): boolean {
  return isAdministrator || EDITOR_SETTINGS.has(entry.id)
}

export function adminSettingsFor(isAdministrator: boolean): AdminSettingsEntry[] {
  return adminSettingsCatalog.filter((entry) => canEditAdminSetting(entry, isAdministrator))
}

export function resolveAdminSettingsEntry(value: string): AdminSettingsEntry | undefined {
  return adminSettingsCatalog.find((entry) => entry.id === value)
    ?? adminSettingsCatalog.find((entry) => entry.configKey === value)
}

export function fieldsForAdminSettingsEntry(entry: AdminSettingsEntry) {
  const fields = schemaSection(entry.configKey).fields
  return entry.fieldKeys ? fields.filter((field) => entry.fieldKeys?.includes(field.key)) : fields
}
