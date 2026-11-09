import { contentFacts } from './content-facts'
import type { ContentArticleDetail, VideoSubtitle } from '../model/content-article'
import type { VideoDanmakuDTO, VideoDetailDTO, VideoEpisodeDTO, VideoPlayerDTO, VideoPlayerSubtitle } from '../model/video-detail'
import { buildContentActions, formatContentCount, formatContentDate, formatMediaDuration, mapContentAuthor, totalMediaDuration } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

/** 播放器自己能解析的字幕格式；TTML 放不了 */
const PLAYER_SUBTITLE_TYPES: Partial<Record<VideoSubtitle['format'], VideoPlayerSubtitle['type']>> = {
  VTT: 'vtt',
  SRT: 'srt',
  ASS: 'ass',
  SSA: 'ass'
}

/**
 * 一集里播放器能挂的字幕，开播显示的排第一：作者标了默认的用默认的，没标（老站迁来的都没标）就用第一条。
 * 同名的加序号区分，免得设置里出现两个一样的「Chinese」。
 */
export function playableSubtitles(subtitles: VideoSubtitle[]): VideoPlayerSubtitle[] {
  const playable = subtitles.flatMap((subtitle) => {
    const type = PLAYER_SUBTITLE_TYPES[subtitle.format]
    return type && subtitle.source.url ? [{ subtitle, type }] : []
  })
  const shownFirst = playable.findIndex(({ subtitle }) => subtitle.defaultSubtitle)
  if (shownFirst > 0) playable.unshift(...playable.splice(shownFirst, 1))
  const seen = new Map<string, number>()
  return playable.map(({ subtitle, type }) => {
    const base = subtitle.label.trim() || subtitle.languageTag
    const count = (seen.get(base) ?? 0) + 1
    seen.set(base, count)
    return { url: subtitle.source.url, type, label: count > 1 ? `${base} ${count}` : base }
  })
}

/** 切到某一集：换片源、海报与字幕，弹幕等其余状态由调用方处理 */
export function playerForEpisode(player: VideoPlayerDTO, episode: VideoEpisodeDTO): VideoPlayerDTO {
  return {
    ...player,
    sourceUrl: episode.sourceUrl ?? '',
    posterUrl: episode.posterUrl ?? player.posterUrl,
    subtitles: episode.subtitles ?? []
  }
}

export function mapContentArticleToVideoDetail(
  article: ContentArticleDetail,
  danmaku: VideoDanmakuDTO[] = []
): VideoDetailDTO {
  if (article.type !== 'VIDEO' || article.content.kind !== 'VIDEO') {
    throw new Error('内容不是视频文章')
  }
  const first = article.content.episodes[0]
  const episodes = article.content.episodes.map((episode, index) => ({
    id: episode.id,
    title: episode.title,
    // 老站迁来的视频没记时长：留空不显示，免得每集都写成 00:00
    duration: episode.source.durationMs ? formatMediaDuration(episode.source.durationMs) : '',
    active: index === 0,
    sourceUrl: episode.source.url,
    posterUrl: episode.poster?.url ?? article.cover?.url ?? '',
    subtitles: playableSubtitles(episode.subtitles)
  }))
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id,
    type: 'VIDEO',
    title: article.title,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views),
    likes: formatContentCount(article.stats.likes),
    liked: false,
    collected: false,
    description: article.bodyHtml || article.summary,
    tags: [...article.tags], facts: contentFacts(article),
    taxonomy: [...article.taxonomy],
    player: {
      provider: 'artplayer',
      sourceUrl: first?.source.url ?? '',
      posterUrl: first?.poster?.url ?? article.cover?.url ?? '',
      duration: formatMediaDuration(first?.source.durationMs ?? null),
      danmakuCount: danmaku.length,
      subtitles: episodes[0]?.subtitles ?? []
    },
    author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0),
    episodes,
    totalDuration: totalMediaDuration(article.content.episodes.map(episode => episode.source)),
    recommendations: [],
    comments: [],
    danmaku,
    promotionImageUrl: '',
    downloadGroups
  }
}
