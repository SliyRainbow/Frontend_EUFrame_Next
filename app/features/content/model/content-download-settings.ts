import type { ContentDraft } from './content-draft'

export const DOWNLOAD_POLICIES = ['ALLOW', 'DISABLED', 'SIGNIN', 'REPLY', 'PASS'] as const
export type DownloadPolicy = typeof DOWNLOAD_POLICIES[number]

export interface DownloadSetting {
  assetId: string
  policy: DownloadPolicy
  filename?: string
}

export interface ContentDownloadSettings {
  resources: DownloadSetting[]
  ebookPolicy: DownloadPolicy
}

export interface ContentDownloadsView extends ContentDownloadSettings {
  resources: Array<DownloadSetting & { filename: string, kind: string, byteSize: number, allowed: boolean }>
  ebookAllowed: boolean
}

export function isDownloadPolicy(value: unknown): value is DownloadPolicy {
  return typeof value === 'string' && (DOWNLOAD_POLICIES as readonly string[]).includes(value)
}

/** Typed resources and separately attached files share one permission per work and asset. */
export function draftDownloadResources(draft: ContentDraft): Array<DownloadSetting & { attached: boolean }> {
  const resources = new Map<string, DownloadSetting & { attached: boolean }>()
  const saved = new Map((draft.downloads?.resources ?? []).map(item => [item.assetId, item]))
  const add = (assetId: string | undefined, filename = '') => {
    if (!assetId || resources.has(assetId)) return
    resources.set(assetId, { assetId, policy: 'ALLOW', filename, ...saved.get(assetId), attached: false })
  }
  add(draft.coverAssetId)
  switch (draft.type) {
    case 'VIDEO':
      draft.video.episodes.forEach(episode => {
        add(episode.videoAssetId, episode.title)
        add(episode.posterAssetId)
        episode.subtitles.forEach(subtitle => add(subtitle.assetId, subtitle.label))
      })
      break
    case 'MUSIC':
      draft.music.tracks.forEach(track => {
        add(track.audioAssetId, track.title)
        add(track.coverAssetId)
        track.lyrics.forEach(lyrics => add(lyrics.sourceAssetId, lyrics.languageTag))
      })
      break
    case 'GALLERY': draft.gallery.images.forEach(image => add(image.assetId, image.title)); break
    case 'GAME': draft.game.releases.forEach(release => release.packages.forEach(item => add(item.assetId, item.label))); break
  }
  saved.forEach(item => { if (!resources.has(item.assetId)) resources.set(item.assetId, { ...item, attached: true }) })
  return [...resources.values()]
}

export function serializeDownloadSettings(draft: ContentDraft): ContentDownloadSettings {
  return {
    resources: draftDownloadResources(draft).map(({ assetId, policy }) => ({ assetId, policy })),
    ebookPolicy: draft.downloads?.ebookPolicy ?? 'ALLOW'
  }
}
