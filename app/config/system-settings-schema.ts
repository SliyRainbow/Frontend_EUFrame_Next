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
      { key: 'enabled', type: 'boolean', default: false },
      { key: 'entries', type: 'quote-list', default: [] }
    ]
  },
  {
    key: 'feature_modules',
    status: 'presentation',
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
      { key: 'allowGuestBrowse', type: 'boolean', default: true, status: 'presentation' },
      { key: 'allowChangeUsername', type: 'boolean', default: true, status: 'planned' },
      {
        key: 'defaultRole',
        type: 'select',
        default: 'USER',
        status: 'planned',
        options: [
          { value: 'USER', labelKey: 'admin.system.opt.role.USER' },
          { value: 'EDITOR', labelKey: 'admin.system.opt.role.EDITOR' }
        ]
      },
      { key: 'usernameMinLength', type: 'number', default: 3, status: 'planned' },
      { key: 'passwordMinLength', type: 'number', default: 6, status: 'planned' },
      { key: 'defaultAvatarUrl', type: 'url', default: '' }
    ]
  },
  {
    key: 'content_policy',
    icon: 'i-lucide-file-check',
    fields: [
      { key: 'requireReviewBeforePublish', type: 'boolean', default: true },
      { key: 'allowComments', type: 'boolean', default: true },
      { key: 'commentRequireReview', type: 'boolean', default: false, status: 'planned' },
      { key: 'allowDanmaku', type: 'boolean', default: true },
      { key: 'sensitiveWords', type: 'textarea', default: '', hasHelp: true, status: 'planned' }
    ]
  },
  {
    key: 'download_policy',
    icon: 'i-lucide-download',
    fields: [
      { key: 'requireLogin', type: 'boolean', default: true, hasHelp: true },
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
    status: 'planned',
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
      { key: 'epayEnabled', type: 'boolean', default: false },
      { key: 'epayGateway', type: 'url', default: 'https://order.eqmemory.cn', hasHelp: true },
      { key: 'epayPid', type: 'text', default: '' },
      // 密钥只写不读：与邮件密码同一套 sensitive 语义，不经公开接口下发
      { key: 'epayKey', type: 'password', default: '', sensitive: true, hasHelp: true }
    ]
  },
  {
    // 注册验证码、找回密码、更换邮箱都靠它发信；设置存库（密码加密），不读环境变量
    key: 'mail_config',
    icon: 'i-lucide-mail',
    fields: [
      { key: 'mailEnabled', type: 'boolean', default: false, hasHelp: true },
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
      { key: 'qqEnabled', type: 'boolean', default: false },
      { key: 'qqAppId', type: 'text', default: '' },
      { key: 'qqAppKey', type: 'password', default: '', sensitive: true },
      { key: 'qqRedirectUri', type: 'url', default: '' }
    ]
  },
  {
    key: 'announcement',
    icon: 'i-lucide-megaphone',
    fields: [
      { key: 'maintenanceMode', type: 'boolean', default: false, hasHelp: true, status: 'planned' },
      { key: 'maintenanceNotice', type: 'textarea', default: '', status: 'planned' },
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
