/**
 * 系统设置表单的分组、字段及校验配置。
 *
 * 分组 key 对应后端配置键，保存提交完整分组。文案由 admin.system 命名空间提供，
 * sensitive 标记控制编辑展示，实际读写权限由后端校验。
 */

import { DEFAULT_LINK_HOSTS } from '../features/content/model/game'
import type { SiteQuote } from '../features/system/model/siteQuotes'

export type SettingsFieldType
  = | 'text'
    | 'textarea'
    | 'number'
    | 'boolean'
    | 'select'
    | 'url'
    | 'image'
    | 'password'
    | 'quote-list'

export interface SettingsSelectOption {
  value: string
  labelKey: string
}

export type SettingsStatus = 'active' | 'presentation' | 'planned' | 'restartRequired'

export interface SettingsField {
  key: string
  type: SettingsFieldType
  default: string | number | boolean | SiteQuote[]
  /** select 专用 */
  options?: SettingsSelectOption[]
  /** 是否敏感字段（密码 / 密钥）：仅管理端可写，不经公开接口下发 */
  sensitive?: boolean
  /** 是否有帮助文案（admin.system.help.<section>.<field>） */
  hasHelp?: boolean
  status?: SettingsStatus
  /** 是否独占双栏整行（例如总开关、图片上传项或长描述项） */
  wide?: boolean
  /** 同分组关联的主开关字段名（未开启时提示可预先配置，主开关开启后生效） */
  dependsOn?: string
}

export interface SettingsSection {
  key: string
  status?: SettingsStatus
  icon: string
  fields: SettingsField[]
}

export const systemSettingsSchema: SettingsSection[] = [
  {
    key: 'site_basic',
    icon: 'i-lucide-globe',
    fields: [
      { key: 'siteName', type: 'text', default: 'EUFrame', hasHelp: true },
      { key: 'siteUrl', type: 'url', default: '', hasHelp: true },
      { key: 'slogan', type: 'text', default: '', hasHelp: true },
      { key: 'mascotName', type: 'text', default: '', hasHelp: true },
      { key: 'logoUrl', type: 'image', default: '', hasHelp: true, wide: true },
      { key: 'faviconUrl', type: 'image', default: '', hasHelp: true, wide: true },
      { key: 'homeHeroUrl', type: 'image', default: '', hasHelp: true, wide: true },
      { key: 'authBannerUrl', type: 'image', default: '', hasHelp: true, wide: true },
      { key: 'ogImageUrl', type: 'image', default: '', hasHelp: true, wide: true },
      { key: 'description', type: 'textarea', default: '', hasHelp: true },
      { key: 'keywords', type: 'text', default: '', hasHelp: true },
      { key: 'contactEmail', type: 'text', default: '', hasHelp: true },
      { key: 'copyright', type: 'text', default: '', hasHelp: true },
      { key: 'icpBeian', type: 'text', default: '' },
      { key: 'policeBeian', type: 'text', default: '', hasHelp: true }
    ]
  },
  {
    key: 'site_quotes',
    icon: 'i-lucide-quote',
    fields: [
      { key: 'enabled', type: 'boolean', default: false, wide: true },
      { key: 'entries', type: 'quote-list', default: [], dependsOn: 'enabled' }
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
      { key: 'market', type: 'boolean', default: true, hasHelp: true },
      { key: 'search', type: 'boolean', default: true },
      { key: 'mascot', type: 'boolean', default: true },
      { key: 'checkin', type: 'boolean', default: true },
      { key: 'contentPass', type: 'boolean', default: true },
      { key: 'decorations', type: 'boolean', default: true },
      { key: 'userTheme', type: 'boolean', default: true },
      { key: 'messages', type: 'boolean', default: true }
    ]
  },
  {
    key: 'user_policy',
    icon: 'i-lucide-user-cog',
    fields: [
      { key: 'allowRegistration', type: 'boolean', default: true },
      { key: 'requireEmailVerification', type: 'boolean', default: false, hasHelp: true, dependsOn: 'allowRegistration' },
      { key: 'allowGuestBrowse', type: 'boolean', default: true, hasHelp: true },
      { key: 'allowChangeUsername', type: 'boolean', default: true },
      { key: 'enableProfileRace', type: 'boolean', default: true, hasHelp: true },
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
      { key: 'passwordMinLength', type: 'number', default: 8 },
      { key: 'defaultAvatarUrl', type: 'image', default: '', hasHelp: true, wide: true }
    ]
  },
  {
    key: 'content_policy',
    icon: 'i-lucide-file-check',
    fields: [
      { key: 'requireReviewBeforePublish', type: 'boolean', default: true },
      { key: 'allowComments', type: 'boolean', default: true },
      { key: 'commentRequireReview', type: 'boolean', default: false, dependsOn: 'allowComments' },
      { key: 'allowDanmaku', type: 'boolean', default: true },
      { key: 'sensitiveWords', type: 'textarea', default: '', hasHelp: true }
    ]
  },
  {
    key: 'download_policy',
    icon: 'i-lucide-download',
    fields: [
      { key: 'requireLogin', type: 'boolean', default: true, hasHelp: true, wide: true },
      { key: 'userPerMinute', type: 'number', default: 20 },
      { key: 'userPerHour', type: 'number', default: 200 },
      { key: 'passPerMinute', type: 'number', default: 60 },
      { key: 'passPerHour', type: 'number', default: 600 },
      { key: 'ipPerHour', type: 'number', default: 400, hasHelp: true },
      { key: 'previewUserPerMinute', type: 'number', default: 120 },
      { key: 'previewUserPerHour', type: 'number', default: 1200 },
      { key: 'previewPassPerMinute', type: 'number', default: 300 },
      { key: 'previewPassPerHour', type: 'number', default: 3000 },
      { key: 'previewIpPerHour', type: 'number', default: 2000, hasHelp: true },
      { key: 'linkHosts', type: 'textarea', default: DEFAULT_LINK_HOSTS.join('\n'), hasHelp: true }
    ]
  },
  {
    key: 'community_policy',
    icon: 'i-lucide-message-square',
    fields: [
      { key: 'allowNewThreads', type: 'boolean', default: true },
      { key: 'threadRequireReview', type: 'boolean', default: false, dependsOn: 'allowNewThreads' },
      { key: 'allowGuestView', type: 'boolean', default: true },
      { key: 'dailyPostLimit', type: 'number', default: 0, hasHelp: true, dependsOn: 'allowNewThreads' },
      { key: 'minLevelToPost', type: 'number', default: 0, hasHelp: true, dependsOn: 'allowNewThreads' }
    ]
  },
  {
    key: 'mall_policy',
    status: 'active',
    icon: 'i-lucide-shopping-bag',
    fields: [
      { key: 'mallEnabled', type: 'boolean', default: true, hasHelp: true },
      { key: 'requireProductReview', type: 'boolean', default: true, hasHelp: true, dependsOn: 'mallEnabled' },
      { key: 'allowPointsPayment', type: 'boolean', default: true, dependsOn: 'mallEnabled' },
      { key: 'minWithdrawAmount', type: 'number', default: 100, hasHelp: true, dependsOn: 'mallEnabled' }
    ]
  },
  {
    key: 'mall_payment',
    icon: 'i-lucide-credit-card',
    fields: [
      { key: 'epayEnabled', type: 'boolean', default: false, wide: true },
      { key: 'epayAlipayEnabled', type: 'boolean', default: false, hasHelp: true, dependsOn: 'epayEnabled' },
      { key: 'epayWechatEnabled', type: 'boolean', default: false, hasHelp: true, dependsOn: 'epayEnabled' },
      { key: 'rechargePresetAmounts', type: 'text', default: '10, 20, 50, 100, 200, 500', hasHelp: true, wide: true },
      { key: 'rechargeNotice', type: 'textarea', default: '', hasHelp: true, wide: true },
      { key: 'epayGateway', type: 'url', default: '', hasHelp: true, dependsOn: 'epayEnabled' },
      { key: 'epayPid', type: 'text', default: '', dependsOn: 'epayEnabled' },
      { key: 'epayMerchantPrivateKey', type: 'textarea', default: '', sensitive: true, hasHelp: true, wide: true, dependsOn: 'epayEnabled' },
      { key: 'epayPlatformPublicKey', type: 'textarea', default: '', sensitive: true, hasHelp: true, wide: true, dependsOn: 'epayEnabled' }
    ]
  },
  {
    key: 'mail_config',
    icon: 'i-lucide-mail',
    fields: [
      { key: 'mailEnabled', type: 'boolean', default: false, hasHelp: true, wide: true },
      { key: 'smtpHost', type: 'text', default: '', dependsOn: 'mailEnabled' },
      { key: 'smtpPort', type: 'number', default: 465, hasHelp: true, dependsOn: 'mailEnabled' },
      {
        key: 'smtpSecurity',
        type: 'select',
        default: 'SSL',
        dependsOn: 'mailEnabled',
        options: [
          { value: 'SSL', labelKey: 'admin.system.opt.smtpSecurity.SSL' },
          { value: 'STARTTLS', labelKey: 'admin.system.opt.smtpSecurity.STARTTLS' },
          { value: 'NONE', labelKey: 'admin.system.opt.smtpSecurity.NONE' }
        ]
      },
      { key: 'smtpAuth', type: 'boolean', default: true, hasHelp: true, dependsOn: 'mailEnabled' },
      { key: 'smtpUsername', type: 'text', default: '', dependsOn: 'smtpAuth' },
      { key: 'smtpPassword', type: 'password', default: '', sensitive: true, hasHelp: true, dependsOn: 'smtpAuth' },
      { key: 'fromAddress', type: 'text', default: '', dependsOn: 'mailEnabled' },
      { key: 'fromName', type: 'text', default: '', dependsOn: 'mailEnabled' },
      { key: 'subjectPrefix', type: 'text', default: '', hasHelp: true, dependsOn: 'mailEnabled' },
      { key: 'footerText', type: 'textarea', default: '', hasHelp: true, dependsOn: 'mailEnabled' }
    ]
  },
  {
    key: 'oauth_config',
    icon: 'i-lucide-log-in',
    fields: [
      { key: 'qqEnabled', type: 'boolean', default: false, wide: true },
      { key: 'qqAppId', type: 'text', default: '', dependsOn: 'qqEnabled' },
      { key: 'qqAppKey', type: 'password', default: '', sensitive: true, dependsOn: 'qqEnabled' },
      { key: 'qqRedirectUri', type: 'url', default: '', hasHelp: true, wide: true, dependsOn: 'qqEnabled' }
    ]
  },
  {
    key: 'announcement',
    icon: 'i-lucide-megaphone',
    fields: [
      { key: 'maintenanceMode', type: 'boolean', default: false, hasHelp: true, wide: true },
      { key: 'maintenanceNotice', type: 'textarea', default: '', dependsOn: 'maintenanceMode' },
      { key: 'announcementEnabled', type: 'boolean', default: false, wide: true },
      { key: 'announcementText', type: 'textarea', default: '', dependsOn: 'announcementEnabled' },
      {
        key: 'announcementLevel',
        type: 'select',
        default: 'info',
        dependsOn: 'announcementEnabled',
        options: [
          { value: 'info', labelKey: 'admin.system.opt.level.info' },
          { value: 'warning', labelKey: 'admin.system.opt.level.warning' },
          { value: 'critical', labelKey: 'admin.system.opt.level.critical' }
        ]
      }
    ]
  }
]
