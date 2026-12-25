export const DOWNLOAD_POLICIES = ['ALLOW', 'DISABLED', 'SIGNIN', 'REPLY', 'PASS'] as const
export type DownloadPolicy = typeof DOWNLOAD_POLICIES[number]

export interface DownloadSetting {
  assetId: string
  policy: DownloadPolicy
  filename?: string
  /** 区分主媒体槽位策略快照（false）与底部独立附加文件（true）；服务端反序列化缺省（undefined）且不在主槽位时视为独立附加文件。 */
  attached?: boolean
}

export interface ContentDownloadSettings {
  resources: DownloadSetting[]
  ebookPolicy: DownloadPolicy
}

export interface ContentDownloadsView extends ContentDownloadSettings {
  resources: Array<DownloadSetting & { filename: string, kind: string, byteSize: number, allowed: boolean }>
  ebookAllowed: boolean
}

/** 面向下载权限汇总的结构化作品草稿最小投影，保持本模块零反向依赖以避免与 draft.ts 形成循环。 */
export type DownloadableDraft =
  | {
    type: 'VIDEO'
    coverAssetId?: string
    downloads?: ContentDownloadSettings
    video: {
      episodes: ReadonlyArray<{
        title: string
        videoAssetId: string
        posterAssetId?: string
        subtitles: ReadonlyArray<{ assetId: string, label: string }>
      }>
    }
  }
  | {
    type: 'MUSIC'
    coverAssetId?: string
    downloads?: ContentDownloadSettings
    music: {
      tracks: ReadonlyArray<{
        title: string
        audioAssetId: string
        coverAssetId?: string
        lyrics: ReadonlyArray<{ sourceAssetId?: string, languageTag: string }>
      }>
    }
  }
  | {
    type: 'GALLERY'
    coverAssetId?: string
    downloads?: ContentDownloadSettings
    gallery: {
      images: ReadonlyArray<{ assetId: string, title: string }>
    }
  }
  | {
    type: 'GAME'
    coverAssetId?: string
    downloads?: ContentDownloadSettings
    game: {
      releases: ReadonlyArray<{
        packages: ReadonlyArray<{ assetId: string, label: string }>
      }>
    }
  }
  | {
    type: 'LITERATURE'
    coverAssetId?: string
    downloads?: ContentDownloadSettings
  }

export function isDownloadPolicy(value: unknown): value is DownloadPolicy {
  return typeof value === 'string' && (DOWNLOAD_POLICIES as readonly string[]).includes(value)
}

/**
 * 汇总作品内的结构化主媒体与独立附加文件的下载权限配置。
 *
 * 规则：
 * 1. 各品类结构化媒体（分集视频/海报/字幕、曲目音频/封面/歌词、图集图片、游戏安装包）保留作者配置的下载条件；
 * 2. 作品主封面作为公开展示信息，若未与上述受限主媒体共用同一资产，固定默认允许下载（`ALLOW`）；
 * 3. 不属于任何结构化媒体槽位的已登记资源标记为独立附加文件（`attached: true`）。
 */
export function draftDownloadResources(draft: DownloadableDraft): Array<DownloadSetting & { attached: boolean }> {
  const resources = new Map<string, DownloadSetting & { attached: boolean }>()
  const saved = new Map((draft.downloads?.resources ?? []).map(item => [item.assetId, item]))
  const add = (assetId: string | undefined, filename = '') => {
    if (!assetId || resources.has(assetId)) return
    resources.set(assetId, { assetId, policy: 'ALLOW', filename, ...saved.get(assetId), attached: false })
  }
  switch (draft.type) {
    case 'VIDEO':
      draft.video.episodes.forEach((episode) => {
        add(episode.videoAssetId, episode.title)
        add(episode.posterAssetId)
        episode.subtitles.forEach(subtitle => add(subtitle.assetId, subtitle.label))
      })
      break
    case 'MUSIC':
      draft.music.tracks.forEach((track) => {
        add(track.audioAssetId, track.title)
        add(track.coverAssetId)
        track.lyrics.forEach(lyrics => add(lyrics.sourceAssetId, lyrics.languageTag))
      })
      break
    case 'GALLERY':
      draft.gallery.images.forEach(image => add(image.assetId, image.title))
      break
    case 'GAME':
      draft.game.releases.forEach(release => release.packages.forEach(item => add(item.assetId, item.label)))
      break
  }
  if (draft.coverAssetId && !resources.has(draft.coverAssetId)) {
    resources.set(draft.coverAssetId, {
      assetId: draft.coverAssetId,
      policy: 'ALLOW',
      filename: saved.get(draft.coverAssetId)?.filename ?? '',
      attached: false
    })
  }
  saved.forEach((item) => {
    if (!resources.has(item.assetId) && item.attached !== false) {
      resources.set(item.assetId, { ...item, attached: true })
    }
  })
  return [...resources.values()]
}

/** 读取指定资产的下载条件；尚未配置时默认允许下载（`ALLOW`）。 */
export function resolveAssetDownloadPolicy(
  settings: ContentDownloadSettings | undefined,
  assetId: string | undefined
): DownloadPolicy {
  if (!assetId || !settings) return 'ALLOW'
  return settings.resources.find(item => item.assetId === assetId)?.policy ?? 'ALLOW'
}

/** 以不可变方式更新单个资产的下载条件，并完整保留其余主媒体与独立附件配置。 */
export function updateAssetDownloadPolicy(
  draft: DownloadableDraft,
  assetId: string,
  policy: DownloadPolicy
): ContentDownloadSettings {
  if (!assetId) {
    return {
      resources: draftDownloadResources(draft),
      ebookPolicy: draft.downloads?.ebookPolicy ?? 'ALLOW'
    }
  }
  const current = draftDownloadResources(draft)
  const exists = current.some(item => item.assetId === assetId)
  const resources = exists
    ? current.map(item => item.assetId === assetId ? { ...item, policy } : item)
    : [...current, { assetId, policy, attached: false }]
  return {
    resources,
    ebookPolicy: draft.downloads?.ebookPolicy ?? 'ALLOW'
  }
}

/** 批量将一组资产统一更新为相同下载条件（用于图集一键批量设置）。 */
export function updateBatchAssetDownloadPolicies(
  draft: DownloadableDraft,
  assetIds: readonly string[],
  policy: DownloadPolicy
): ContentDownloadSettings {
  const targetSet = new Set(assetIds.filter(Boolean))
  const current = draftDownloadResources(draft)
  const seen = new Set<string>()
  const resources = current.map((item) => {
    if (!targetSet.has(item.assetId)) return item
    seen.add(item.assetId)
    return { ...item, policy }
  })
  targetSet.forEach((assetId) => {
    if (!seen.has(assetId)) resources.push({ assetId, policy, attached: false })
  })
  return {
    resources,
    ebookPolicy: draft.downloads?.ebookPolicy ?? 'ALLOW'
  }
}

/** 提取不属于结构化主媒体槽位的独立附加下载文件（`attached: true`）。 */
export function extraDownloadAttachments(draft: DownloadableDraft): DownloadSetting[] {
  return draftDownloadResources(draft)
    .filter(item => item.attached)
    .map(({ attached: _, ...item }) => item)
}

export function serializeDownloadSettings(draft: DownloadableDraft): ContentDownloadSettings {
  return {
    resources: draftDownloadResources(draft).map(({ assetId, policy }) => ({ assetId, policy })),
    ebookPolicy: draft.downloads?.ebookPolicy ?? 'ALLOW'
  }
}
