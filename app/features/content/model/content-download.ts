/**
 * 通用下载的视图模型。
 *
 * 所有内容类型（视频/音乐/图集/文学/游戏）经 buildDownloadManifest 统一投影成
 * 「分组 + 资源」结构，下载弹窗据此渲染、逐个向 /download-url 换取预签名 URL。
 * 资源只携带 assetId（真实文件名与下载权限都由后端在签发时决定），前端不碰原始存储地址。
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

export interface DownloadResource {
  /** 弹窗内的稳定 key（v-for + 勾选集） */
  key: string
  /** 媒体资产 id，用于向 /media-assets/{assetId}/download-url 换取预签名下载 URL */
  assetId: string
  kind: DownloadResourceKind
  /** 语义标签 i18n key（无动态内容时展示） */
  labelKey: string
  /** 动态标签（分集标题 / 曲目名 / 平台…），存在时覆盖 labelKey */
  labelText?: string
  byteSize: number
  /** 游戏文件的目标平台与架构（OTHER / ANY 表示不区分，不显示） */
  platform?: string
  architecture?: string
}

/** 外站链接（游戏的网盘链接）：公开详情里只有名称与域名 */
export interface DownloadLink {
  id: string
  label: string
  /** 链接去哪：名称本身不是网盘名时给网盘名，否则给域名 */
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
