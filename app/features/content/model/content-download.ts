/**
 * 通用下载的视图模型。
 *
 * 所有内容类型（视频/音乐/图集/文学/游戏）经 buildDownloadManifest 统一投影成
 * 「分组 + 资源」结构，下载弹窗据此渲染、逐个向 /download-url 换取预签名 URL。
 * 资源只携带 assetId（真实文件名与下载权限都由后端在签发时决定），前端不碰原始存储地址。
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
}

export interface DownloadResourceGroup {
  key: string
  /** 分组标题 i18n key */
  labelKey: string
  resources: DownloadResource[]
}
