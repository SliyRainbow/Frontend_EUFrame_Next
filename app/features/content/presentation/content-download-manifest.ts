import type { ContentArticleDetail, MediaSource } from '../model/content-article'
import type { DownloadResource, DownloadResourceGroup, DownloadResourceKind } from '../model/content-download'

type DraftResource = Omit<DownloadResource, 'key'>

function pick(source: MediaSource, kind: DownloadResourceKind, labelKey: string, labelText?: string): DraftResource {
  return {
    assetId: String(source.id),
    kind,
    labelKey,
    byteSize: Math.max(0, source.byteSize),
    ...(labelText ? { labelText } : {})
  }
}

/**
 * 把一篇内容详情投影成「可下载资源分组」。主媒介分组排在最前（弹窗默认勾选它），
 * 封面/字幕/歌词等附属资源排在后面。资源键在分组内以序号保证唯一。
 *
 * 说明：文学暂无独立文件（正文 txt/epub 导出属后端 P1），故只产出封面。
 */
export function buildDownloadManifest(article: ContentArticleDetail): DownloadResourceGroup[] {
  const groups: DownloadResourceGroup[] = []
  const add = (key: string, labelKey: string, drafts: DraftResource[]) => {
    if (drafts.length) {
      groups.push({ key, labelKey, resources: drafts.map((draft, index) => ({ ...draft, key: `${key}:${index}` })) })
    }
  }

  const content = article.content
  switch (content.kind) {
    case 'VIDEO': {
      const videos: DraftResource[] = []
      const posters: DraftResource[] = []
      const subtitles: DraftResource[] = []
      content.episodes.forEach((episode, index) => {
        const label = episode.title || (content.episodes.length > 1 ? `#${episode.position || index + 1}` : undefined)
        videos.push(pick(episode.source, 'video', 'download.resource.video', label))
        if (episode.poster) posters.push(pick(episode.poster, 'image', 'download.resource.poster', label))
        episode.subtitles.forEach(subtitle =>
          subtitles.push(pick(subtitle.source, 'subtitle', 'download.resource.subtitle', subtitle.label || subtitle.languageTag)))
      })
      add('video', 'download.groups.video', videos)
      add('subtitle', 'download.groups.subtitle', subtitles)
      add('poster', 'download.groups.poster', posters)
      break
    }
    case 'MUSIC': {
      const audio: DraftResource[] = []
      const lyrics: DraftResource[] = []
      content.tracks.forEach((track, index) => {
        audio.push(pick(track.source, 'audio', 'download.resource.audio', track.title || `#${track.position || index + 1}`))
        track.lyrics.forEach(line => {
          if (line.source) lyrics.push(pick(line.source, 'lyrics', 'download.resource.lyrics', line.languageTag || undefined))
        })
      })
      add('audio', 'download.groups.audio', audio)
      add('lyrics', 'download.groups.lyrics', lyrics)
      break
    }
    case 'GALLERY': {
      const images = content.images.map((image, index) =>
        pick(image.source, 'image', 'download.resource.image', image.title || `#${image.position || index + 1}`))
      add('image', 'download.groups.image', images)
      break
    }
    case 'GAME': {
      const archives = content.packages.map(pack =>
        pick(pack.source, 'archive', 'download.resource.archive', `${pack.platform}${pack.versionName ? ` · v${pack.versionName}` : ''}`))
      add('archive', 'download.groups.archive', archives)
      break
    }
    case 'LITERATURE': {
      // 文学暂无可下载文件——正文的 txt/epub 导出属后端 P1；封面不单独作为下载项，
      // 否则"下载"只给一张封面对读者是误导。P0 阶段文学不出现下载入口。
      break
    }
  }

  // 封面作为附属下载项：仅在已有主媒介时追加，绝不产出"只有封面"的下载入口
  // （否则无资源包的游戏会出现一个只给封面的误导性下载按钮）。
  if (groups.length > 0 && article.cover) {
    add('cover', 'download.groups.cover', [pick(article.cover, 'image', 'download.resource.cover')])
  }

  return groups
}
