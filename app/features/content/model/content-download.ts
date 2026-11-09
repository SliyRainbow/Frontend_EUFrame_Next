/**
 * 通用下载的视图模型。
 *
 * 所有内容类型（视频/音乐/图集/文学/游戏）经 buildDownloadManifest 统一投影成
 * 「分组 + 资源」结构，下载弹窗据此渲染。媒体凭 assetId 换取下载地址，小说凭作品 ID 和格式导出。
 * 文件名与下载权限由后端决定，前端不持有原始存储地址。
 * 游戏的网盘链接不经站内下载，作为分组里的链接列出，地址与提取码登录后按 id 换取。
 */
export type DownloadResourceKind =
  | 'video'
  | 'audio'
  | 'image'
  | 'subtitle'
  | 'lyrics'
  | 'archive'
  | 'document'

export type LiteratureExportFormat = 'TXT' | 'EPUB' | 'MOBI'

interface DownloadResourceBase {
  /** 弹窗内的稳定 key（v-for + 勾选集） */
  key: string
  kind: DownloadResourceKind
  /** 语义标签 i18n key（无动态内容时展示） */
  labelKey: string
  /** 动态标签（分集标题 / 曲目名 / 平台…），存在时覆盖 labelKey */
  labelText?: string
  byteSize: number
  articleId?: string
  policy?: import('./content-download-settings').DownloadPolicy
  allowed?: boolean
  /** 游戏文件的目标平台与架构（OTHER / ANY 表示不区分，不显示） */
  platform?: string
  architecture?: string
}

export interface MediaDownloadResource extends DownloadResourceBase {
  assetId: string
  ebook?: never
}

export interface LiteratureDownloadResource extends DownloadResourceBase {
  ebook: { articleId: string, format: LiteratureExportFormat }
  assetId?: never
}

export type DownloadResource = MediaDownloadResource | LiteratureDownloadResource

/** 外站链接（游戏的网盘链接）：公开详情里只有名称与域名 */
export interface DownloadLink {
  id: string
  label: string
  /** 链接去哪：名称本身不是网盘名时给网盘名，否则给域名 */
  downloadPolicy?: import('./content-download-settings').DownloadPolicy
  destination: string
  platform: string
}

/** 按 id 换到的完整地址与提取码 */
export interface RevealedDownloadLink {
  url: string
  extractionCode: string
}

export interface DownloadResourceGroup {
  key: string
  /** 分组标题 i18n key */
  labelKey: string
  /** 动态标题（游戏的版本号与发布日期），存在时覆盖 labelKey */
  labelText?: string
  resources: DownloadResource[]
  links?: DownloadLink[]
  /** 这一组的说明（游戏的版本说明），折叠显示 */
  notes?: string
}
