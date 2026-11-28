/**
 * 系统设置表单的分组、字段及校验配置。
 *
 * 分组 key 对应后端配置键，保存提交完整分组。文案由 admin.system 命名空间提供，
 * sensitive 标记控制编辑展示，实际读写权限由后端校验。
 */

import { DEFAULT_LINK_HOSTS } from '../features/content/model/game'
import type { SiteQuote } from '../features/system/model/site-quotes'

export type SettingsFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'url'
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
  /** 是否独占双栏整行（例如总开关或长描述项） */
  wide?: boolean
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
    key: 'site_quotes',
    icon: 'i-lucide-quote',
    fields: [
      { key: 'enabled', type: 'boolean', default: false, wide: true },
      { key: 'entries', type: 'quote-list', default: [] }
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
      { key: 'requireEmailVerification', type: 'boolean', default: false, hasHelp: true },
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
      { key: 'passwordMinLength', type: 'number', default: 8 },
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
      // 默认值展示内置列表，管理员在其上增删；保存后以存下的列表为准
      { key: 'linkHosts', type: 'textarea', default: DEFAULT_LINK_HOSTS.join('\n'), hasHelp: true }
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
    // 每一项后端都在用。货币符号、积分兑换比例、全站运费已退役：只收人民币，积分与现金是商品上两种独立的价格，
    // 运费归店铺——后端白名单也删了它们，再提交会被拒（「配置包含未知字段」）。
    status: 'active',
    icon: 'i-lucide-shopping-bag',
    fields: [
      { key: 'mallEnabled', type: 'boolean', default: true },
      { key: 'requireProductReview', type: 'boolean', default: true, hasHelp: true },
      { key: 'allowPointsPayment', type: 'boolean', default: true },
      // 店铺单笔提现的下限（元），缺省与后端 RuntimeSettingsProvider 一致
      { key: 'minWithdrawAmount', type: 'number', default: 100, hasHelp: true }
    ]
  },
  {
    key: 'mall_payment',
    icon: 'i-lucide-credit-card',
    fields: [
      { key: 'epayEnabled', type: 'boolean', default: false, wide: true },
      { key: 'epayAlipayEnabled', type: 'boolean', default: false, hasHelp: true },
      { key: 'epayWechatEnabled', type: 'boolean', default: false, hasHelp: true },
      { key: 'rechargePresetAmounts', type: 'text', default: '10, 20, 50, 100, 200, 500', hasHelp: true, wide: true },
      { key: 'rechargeNotice', type: 'textarea', default: '', hasHelp: true, wide: true },
      { key: 'epayGateway', type: 'url', default: 'https://order.eqmemory.cn', hasHelp: true },
      { key: 'epayPid', type: 'text', default: '' },
      // 密钥只写不读：与邮件密码同一套 sensitive 语义，不经公开接口下发
      { key: 'epayMerchantPrivateKey', type: 'textarea', default: '', sensitive: true, hasHelp: true, wide: true },
      { key: 'epayPlatformPublicKey', type: 'textarea', default: '', sensitive: true, hasHelp: true, wide: true }
    ]
  },
  {
    // 注册验证码、找回密码、更换邮箱都靠它发信；设置存库（密码加密），不读环境变量
    key: 'mail_config',
    icon: 'i-lucide-mail',
    fields: [
      { key: 'mailEnabled', type: 'boolean', default: false, hasHelp: true, wide: true },
      { key: 'smtpHost', type: 'text', default: '' },
      { key: 'smtpPort', type: 'number', default: 465, hasHelp: true },
      {
        key: 'smtpSecurity',
        type: 'select',
        default: 'SSL',
        options: [
          { value: 'SSL', labelKey: 'admin.system.opt.smtpSecurity.SSL' },
          { value: 'STARTTLS', labelKey: 'admin.system.opt.smtpSecurity.STARTTLS' },
          { value: 'NONE', labelKey: 'admin.system.opt.smtpSecurity.NONE' }
        ]
      },
      // 旧站 PHPMailer 的 SMTPAuth：发信前用账号密码登录服务器
      { key: 'smtpAuth', type: 'boolean', default: true, hasHelp: true },
      { key: 'smtpUsername', type: 'text', default: '' },
      { key: 'smtpPassword', type: 'password', default: '', sensitive: true, hasHelp: true },
      { key: 'fromAddress', type: 'text', default: '' },
      { key: 'fromName', type: 'text', default: '' },
      { key: 'subjectPrefix', type: 'text', default: '', hasHelp: true },
      { key: 'footerText', type: 'textarea', default: '', hasHelp: true }
    ]
  },
  {
    key: 'oauth_config',
    icon: 'i-lucide-log-in',
    fields: [
      { key: 'qqEnabled', type: 'boolean', default: false, wide: true },
      { key: 'qqAppId', type: 'text', default: '' },
      { key: 'qqAppKey', type: 'password', default: '', sensitive: true },
      { key: 'qqRedirectUri', type: 'url', default: '', wide: true }
    ]
  },
  {
    key: 'announcement',
    icon: 'i-lucide-megaphone',
    fields: [
      { key: 'maintenanceMode', type: 'boolean', default: false, hasHelp: true, wide: true },
      { key: 'maintenanceNotice', type: 'textarea', default: '' },
      { key: 'announcementEnabled', type: 'boolean', default: false, wide: true },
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
