/**
 * 系统设置「schema 驱动」定义。
 *
 * 设计目的：把"有哪些设置项"沉淀成纯数据，admin/system 页面据此自动渲染分组表单，
 * 新增 / 调整设置项只改这份 schema + 补一条 i18n 文案，无需改页面逻辑。
 *
 * 与后端的契约：
 *   - 每个 section.key 即一条 sys_config 的 configKey（如 site_basic）。
 *   - 页面用现有 GET /api/admin/system/configs 一次拉全部，按 key 装配；保存仍按 key 走
 *     POST /api/admin/system/config（整组 JSON）。
 *   - 标了 sensitive 的字段（邮件密码 / 存储密钥）不会经公开接口下发，仅管理端可写。
 *
 * i18n 约定（见 i18n/locales/*\/admin.ts 的 admin.system）：
 *   - 分组标题 / 说明： admin.system.sections.<sectionKey>.{title,desc}
 *   - 字段标签：       admin.system.fields.<sectionKey>.<fieldKey>
 *   - 字段帮助（可选）： admin.system.help.<sectionKey>.<fieldKey>
 *   - 下拉项标签：     字段内 options[].labelKey 显式给出
 */

export type SettingsFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'url'
  | 'password'

export interface SettingsSelectOption {
  value: string
  labelKey: string
}

export interface SettingsField {
  key: string
  type: SettingsFieldType
  default: string | number | boolean
  /** select 专用 */
  options?: SettingsSelectOption[]
  /** 是否敏感字段（密码 / 密钥）：仅管理端可写，不经公开接口下发 */
  sensitive?: boolean
  /** 是否有帮助文案（admin.system.help.<section>.<field>） */
  hasHelp?: boolean
}

export interface SettingsSection {
  key: string
  icon: string
  fields: SettingsField[]
}

export const systemSettingsSchema: SettingsSection[] = [
  {
    key: 'site_basic',
    icon: 'i-lucide-globe',
    fields: [
      { key: 'siteName', type: 'text', default: 'EUFrame' },
      { key: 'siteUrl', type: 'url', default: '' },
      { key: 'logoUrl', type: 'url', default: '' },
      { key: 'faviconUrl', type: 'url', default: '' },
      { key: 'slogan', type: 'text', default: '' },
      { key: 'description', type: 'textarea', default: '' },
      { key: 'keywords', type: 'text', default: '', hasHelp: true },
      { key: 'icpBeian', type: 'text', default: '' },
      { key: 'policeBeian', type: 'text', default: '' },
      { key: 'copyright', type: 'text', default: '' },
      { key: 'contactEmail', type: 'text', default: '' }
    ]
  },
  {
    key: 'feature_modules',
    icon: 'i-lucide-toggle-right',
    fields: [
      { key: 'video', type: 'boolean', default: true },
      { key: 'music', type: 'boolean', default: true },
      { key: 'gallery', type: 'boolean', default: true },
      { key: 'literature', type: 'boolean', default: true },
      { key: 'games', type: 'boolean', default: true },
      { key: 'community', type: 'boolean', default: true },
      { key: 'market', type: 'boolean', default: true },
      { key: 'search', type: 'boolean', default: true }
    ]
  },
  {
    key: 'user_policy',
    icon: 'i-lucide-user-cog',
    fields: [
      { key: 'allowRegistration', type: 'boolean', default: true },
      { key: 'requireEmailVerification', type: 'boolean', default: false },
      { key: 'allowGuestBrowse', type: 'boolean', default: true },
      { key: 'allowChangeUsername', type: 'boolean', default: true },
      {
        key: 'defaultRole',
        type: 'select',
        default: 'USER',
        options: [
          { value: 'USER', labelKey: 'admin.system.opt.role.USER' },
          { value: 'EDITOR', labelKey: 'admin.system.opt.role.EDITOR' }
        ]
      },
      { key: 'usernameMinLength', type: 'number', default: 3 },
      { key: 'passwordMinLength', type: 'number', default: 6 },
      { key: 'defaultAvatarUrl', type: 'url', default: '' }
    ]
  },
  {
    key: 'content_policy',
    icon: 'i-lucide-file-check',
    fields: [
      { key: 'requireReviewBeforePublish', type: 'boolean', default: true },
      { key: 'allowComments', type: 'boolean', default: true },
      { key: 'commentRequireReview', type: 'boolean', default: false },
      { key: 'allowDanmaku', type: 'boolean', default: true },
      { key: 'sensitiveWords', type: 'textarea', default: '', hasHelp: true },
      { key: 'maxUploadSizeMb', type: 'number', default: 1024 },
      { key: 'allowedFileTypes', type: 'text', default: 'mp4,mp3,jpg,png,gif,pdf,epub', hasHelp: true }
    ]
  },
  {
    key: 'community_policy',
    icon: 'i-lucide-message-square',
    fields: [
      { key: 'allowNewThreads', type: 'boolean', default: true },
      { key: 'threadRequireReview', type: 'boolean', default: false },
      { key: 'allowGuestView', type: 'boolean', default: true },
      { key: 'dailyPostLimit', type: 'number', default: 0, hasHelp: true },
      { key: 'minLevelToPost', type: 'number', default: 0 }
    ]
  },
  {
    key: 'mall_policy',
    icon: 'i-lucide-shopping-bag',
    fields: [
      { key: 'mallEnabled', type: 'boolean', default: true },
      { key: 'currencySymbol', type: 'text', default: '¥' },
      { key: 'pointsPerCurrency', type: 'number', default: 100, hasHelp: true },
      { key: 'allowPointsPayment', type: 'boolean', default: true },
      { key: 'minWithdrawAmount', type: 'number', default: 100 },
      { key: 'shippingFee', type: 'number', default: 0 }
    ]
  },
  {
    key: 'storage_config',
    icon: 'i-lucide-hard-drive',
    fields: [
      {
        key: 'storageType',
        type: 'select',
        default: '123pan',
        options: [
          { value: 'local', labelKey: 'admin.system.opt.storage.local' },
          { value: '123pan', labelKey: 'admin.system.opt.storage.123pan' },
          { value: 'oss', labelKey: 'admin.system.opt.storage.oss' },
          { value: 's3', labelKey: 'admin.system.opt.storage.s3' }
        ]
      },
      { key: 'cdnDomain', type: 'url', default: '' },
      { key: 'maxImageSizeMb', type: 'number', default: 10 },
      { key: 'allowedImageTypes', type: 'text', default: 'jpg,jpeg,png,gif,webp' },
      { key: 'bucket', type: 'text', default: '' },
      { key: 'endpoint', type: 'text', default: '' },
      { key: 'region', type: 'text', default: '' },
      { key: 'accessKeyId', type: 'text', default: '' },
      { key: 'accessKeySecret', type: 'password', default: '', sensitive: true }
    ]
  },
  {
    key: 'mail_config',
    icon: 'i-lucide-mail',
    fields: [
      { key: 'smtpHost', type: 'text', default: '' },
      { key: 'smtpPort', type: 'number', default: 465 },
      { key: 'smtpUsername', type: 'text', default: '' },
      { key: 'smtpPassword', type: 'password', default: '', sensitive: true },
      { key: 'fromAddress', type: 'text', default: '' },
      { key: 'fromName', type: 'text', default: '' },
      { key: 'useSsl', type: 'boolean', default: true }
    ]
  },
  {
    key: 'announcement',
    icon: 'i-lucide-megaphone',
    fields: [
      { key: 'maintenanceMode', type: 'boolean', default: false, hasHelp: true },
      { key: 'maintenanceNotice', type: 'textarea', default: '' },
      { key: 'announcementEnabled', type: 'boolean', default: false },
      { key: 'announcementText', type: 'textarea', default: '' },
      {
        key: 'announcementLevel',
        type: 'select',
        default: 'info',
        options: [
          { value: 'info', labelKey: 'admin.system.opt.level.info' },
          { value: 'warning', labelKey: 'admin.system.opt.level.warning' },
          { value: 'critical', labelKey: 'admin.system.opt.level.critical' }
        ]
      }
    ]
  }
]

/** 公开站点设置（GET /api/system/settings）的结构，供前台消费。 */
export interface PublicSiteSettings {
  site: {
    siteName: string
    siteUrl: string
    logoUrl: string
    faviconUrl: string
    slogan: string
    description: string
    keywords: string
    icpBeian: string
    policeBeian: string
    copyright: string
    contactEmail: string
  }
  modules: {
    video: boolean
    music: boolean
    gallery: boolean
    literature: boolean
    games: boolean
    community: boolean
    market: boolean
    search: boolean
  }
  registration: {
    allowRegistration: boolean
    requireEmailVerification: boolean
    allowGuestBrowse: boolean
  }
  content: {
    allowComments: boolean
    allowDanmaku: boolean
  }
  announcement: {
    maintenanceMode: boolean
    maintenanceNotice: string
    announcementEnabled: boolean
    announcementText: string
    announcementLevel: string
  }
}
