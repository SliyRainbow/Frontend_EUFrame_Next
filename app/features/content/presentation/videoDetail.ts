import type { ContentArticleDetail, VideoSubtitle } from '../model/article'
import type { VideoDanmakuDTO, VideoDetailDTO, VideoEpisodeDTO, VideoPlayerDTO, VideoPlayerSubtitle } from '../model/videoDetail'
import { buildContentActions, formatContentCount, formatContentDate, formatMediaDuration, mapContentAuthor } from './detailPresentation'
import { buildDownloadManifest } from './downloadManifest'

/** 服务端支持的字幕格式到 Artplayer 字幕类型的映射（SSA 统一按 ass 渲染）。 */
const PLAYER_SUBTITLE_TYPES: Record<VideoSubtitle['format'], VideoPlayerSubtitle['type']> = {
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
  danmaku: VideoDanmakuDTO[] = [],
  locale = 'zh-CN'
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
    views: formatContentCount(article.stats.views, locale),
    likes: formatContentCount(article.stats.likes, locale),
    liked: false,
    collected: false,
    summary: article.summary,
    description: article.bodyHtml,
    tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    player: {
      provider: 'artplayer',
      sourceUrl: first?.source.url ?? '',
      posterUrl: first?.poster?.url ?? article.cover?.url ?? '',
      duration: formatMediaDuration(first?.source.durationMs ?? null),
      danmakuCount: danmaku.length,
      subtitles: episodes[0]?.subtitles ?? []
    },
    author: mapContentAuthor(article, locale),
    actions: buildContentActions(article, downloadGroups.length > 0, locale),
    episodes,
    recommendations: [],
    comments: [],
    danmaku,
    downloadGroups
  }
}
