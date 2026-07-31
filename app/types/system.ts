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
  oauth: { qqEnabled: boolean }
  announcement: {
    maintenanceMode: boolean
    maintenanceNotice: string
    announcementEnabled: boolean
    announcementText: string
    announcementLevel: string
  }
}
