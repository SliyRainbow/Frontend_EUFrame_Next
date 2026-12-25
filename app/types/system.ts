import type { RechargeDisplaySettings } from '../features/commerce/model/rechargeSettings'
import type { SiteQuote } from '../features/system/model/siteQuotes'

/** 上传类别，与后端 UploadCategory 的 key 一一对应 */
export type UploadCategoryKey = 'image' | 'video' | 'audio' | 'subtitle' | 'lyrics' | 'archive' | 'document' | 'siteImage'

/** 一类文件的上传规则：允许的扩展名（空表示暂不开放）与单个文件上限 */
export interface UploadRule {
  extensions: string[]
  maxBytes: number
}

/** 公开站点设置（GET /api/v1/system/settings）的结构，供前台消费。 */
export interface PublicSiteSettings {
  recharge: RechargeDisplaySettings
  quotes: { enabled: boolean, entries: SiteQuote[] }
  site: {
    siteName: string
    siteUrl: string
    logoUrl: string
    faviconUrl: string
    homeHeroUrl: string
    authBannerUrl: string
    ogImageUrl: string
    mascotName: string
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
    mascot: boolean
    checkin: boolean
    contentPass: boolean
    decorations: boolean
    userTheme: boolean
    messages: boolean
  }
  registration: {
    allowRegistration: boolean
    /** 注册前要先收邮件验证码 */
    requireEmailVerification: boolean
    allowGuestBrowse: boolean
    /** 是否允许用户自行修改用户名 */
    allowChangeUsername: boolean
    /** 是否开启个人资料「种族/身份设定」字段 */
    enableProfileRace: boolean
    /** 用户名最小长度（区间 3–20） */
    usernameMinLength: number
    /** 密码最小长度（区间 6–32） */
    passwordMinLength: number
    /** 邮件能发：找回密码、更换邮箱要靠它；没配好时这些入口直接说明暂不可用 */
    mailAvailable: boolean
  }
  content: {
    allowComments: boolean
    /** 普通用户发表评论是否先进入待审队列 */
    commentRequireReview: boolean
    allowDanmaku: boolean
    /** 提交是送审还是直接发布：编辑器据此说明按钮的作用 */
    requireReviewBeforePublish: boolean
    /** 游戏网盘链接允许的域名（放行自身及子域名），投稿时就地提示与校验 */
    downloadLinkHosts: string[]
  }
  community: {
    allowNewThreads: boolean
    threadRequireReview: boolean
    allowGuestView: boolean
    dailyPostLimit: number
    minLevelToPost: number
  }
  oauth: { qqEnabled: boolean }
  /** 后台「上传设置」：上传框据此设置可选文件、提示与预检，真正的拦截在上传接口 */
  upload: Record<UploadCategoryKey, UploadRule>
  announcement: {
    maintenanceMode: boolean
    maintenanceNotice: string
    announcementEnabled: boolean
    announcementText: string
    announcementLevel: string
  }
}
