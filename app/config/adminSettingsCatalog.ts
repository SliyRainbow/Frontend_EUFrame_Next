import type { SettingsSection } from './systemSettingsSchema'
import { systemSettingsSchema } from './systemSettingsSchema'

export type AdminSettingsCategory
  = | 'site'
    | 'user-auth'
    | 'content-media'
    | 'community-commerce'
    | 'infrastructure'

export interface AdminSettingsCategoryMeta {
  key: AdminSettingsCategory
  icon: string
  labelKey: string
}

export const ADMIN_SETTINGS_CATEGORIES: readonly AdminSettingsCategoryMeta[] = [
  { key: 'site', icon: 'i-lucide-globe', labelKey: 'admin.system.categories.site' },
  { key: 'user-auth', icon: 'i-lucide-shield-user', labelKey: 'admin.system.categories.userAuth' },
  { key: 'content-media', icon: 'i-lucide-hard-drive', labelKey: 'admin.system.categories.contentMedia' },
  { key: 'community-commerce', icon: 'i-lucide-store', labelKey: 'admin.system.categories.communityCommerce' },
  { key: 'infrastructure', icon: 'i-lucide-plug', labelKey: 'admin.system.categories.infrastructure' }
] as const

export interface AdminSettingsEntry {
  id: string
  configKey: string
  category: AdminSettingsCategory
  route: string
  icon: string
  labelKey: string
  descriptionKey: string
  fieldKeys?: string[]
}

const entries: AdminSettingsEntry[] = [
  catalogEntry('site-basics', 'site_basic', 'site'),
  catalogEntry('site-quotes', 'site_quotes', 'site'),
  catalogEntry('feature-modules', 'feature_modules', 'site'),
  catalogEntry('announcement', 'announcement', 'site', ['announcementEnabled', 'announcementText', 'announcementLevel']),
  catalogEntry('maintenance', 'announcement', 'site', ['maintenanceMode', 'maintenanceNotice']),
  catalogEntry('user-policy', 'user_policy', 'user-auth'),
  catalogEntry('third-party-login', 'oauth_config', 'user-auth'),
  catalogEntry('content-policy', 'content_policy', 'content-media'),
  {
    id: 'upload-policy',
    configKey: 'upload_policy',
    category: 'content-media',
    route: '/admin/system/upload-policy',
    icon: 'i-lucide-upload',
    labelKey: 'admin.system.entries.upload-policy.title',
    descriptionKey: 'admin.system.entries.upload-policy.desc'
  },
  catalogEntry('download-policy', 'download_policy', 'content-media'),
  {
    id: 'storage',
    configKey: 'storage_locations',
    category: 'content-media',
    route: '/admin/system/storage',
    icon: 'i-lucide-hard-drive',
    labelKey: 'admin.system.entries.storage.title',
    descriptionKey: 'admin.system.entries.storage.desc'
  },
  catalogEntry('community-policy', 'community_policy', 'community-commerce'),
  catalogEntry('mall-policy', 'mall_policy', 'community-commerce'),
  catalogEntry('mall-payment', 'mall_payment', 'community-commerce'),
  catalogEntry('mail', 'mail_config', 'infrastructure')
]

function schemaSection(configKey: string): SettingsSection {
  const section = systemSettingsSchema.find(item => item.key === configKey)
  if (!section) throw new Error(`Missing system settings schema for ${configKey}`)
  return section
}

function catalogEntry(
  id: string,
  configKey: string,
  category: AdminSettingsCategory,
  fieldKeys?: string[]
): AdminSettingsEntry {
  const section = schemaSection(configKey)
  return {
    id,
    configKey,
    category,
    route: `/admin/system/${id}`,
    icon: section.icon,
    labelKey: `admin.system.entries.${id}.title`,
    descriptionKey: `admin.system.entries.${id}.desc`,
    fieldKeys
  }
}

export const adminSettingsCatalog = entries

/** 编辑仅可维护全站公告；后端 AdminSystemController 同样只放行编辑写入公告三项字段。 */
const EDITOR_SETTINGS = new Set(['announcement'])

export function canEditAdminSetting(entry: AdminSettingsEntry, isAdministrator: boolean): boolean {
  return isAdministrator || EDITOR_SETTINGS.has(entry.id)
}

export function adminSettingsFor(isAdministrator: boolean): AdminSettingsEntry[] {
  return adminSettingsCatalog.filter(entry => canEditAdminSetting(entry, isAdministrator))
}

export function adminSettingsCategoriesFor(isAdministrator: boolean): Array<{
  category: AdminSettingsCategoryMeta
  entries: AdminSettingsEntry[]
}> {
  const visible = adminSettingsFor(isAdministrator)
  return ADMIN_SETTINGS_CATEGORIES
    .map(category => ({
      category,
      entries: visible.filter(entry => entry.category === category.key)
    }))
    .filter(group => group.entries.length > 0)
}

export function resolveAdminSettingsEntry(value: string): AdminSettingsEntry | undefined {
  return adminSettingsCatalog.find(entry => entry.id === value)
    ?? adminSettingsCatalog.find(entry => entry.configKey === value)
}

export function fieldsForAdminSettingsEntry(entry: AdminSettingsEntry) {
  const section = systemSettingsSchema.find(item => item.key === entry.configKey)
  if (!section) return []
  return entry.fieldKeys ? section.fields.filter(field => entry.fieldKeys?.includes(field.key)) : section.fields
}
