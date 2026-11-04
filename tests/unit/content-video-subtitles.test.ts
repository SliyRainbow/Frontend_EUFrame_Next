/**
 * 视频字幕交给播放器之前的整理：播放器放得了的才挂，开播显示哪条，同名怎么区分；
 * 每一集带着自己的海报与字幕，换集时一起换。
 */
import type { ContentArticleDetail, MediaSource, VideoEpisode, VideoSubtitle } from '../../app/features/content/model/content-article'
import {
  mapContentArticleToVideoDetail,
  playableSubtitles,
  playerForEpisode
} from '../../app/features/content/presentation/content-video-detail'

function media(id: string, url: string): MediaSource {
  return { id, url, mimeType: 'text/plain', byteSize: 1, durationMs: null, width: null, height: null }
}

function subtitle(id: string, overrides: Partial<VideoSubtitle> = {}): VideoSubtitle {
  return {
    id, languageTag: 'zh-CN', label: 'Chinese', format: 'SRT', defaultSubtitle: false,
    source: media(`asset-${id}`, `/subs/${id}.srt`), ...overrides
  }
}

function episode(id: string, overrides: Partial<VideoEpisode> = {}): VideoEpisode {
  return {
    id, title: `第 ${id} 集`, position: Number(id), preview: false,
    source: { ...media(`video-${id}`, `/video/${id}.mp4`), mimeType: 'video/mp4', durationMs: 60_000 },
    poster: null, subtitles: [], ...overrides
  }
}

function article(episodes: VideoEpisode[]): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', slug: null, title: '字幕测试', summary: '',
    bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 1, tags: [], taxonomy: [],
    cover: media('cover', '/cover.jpg'), author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content: { kind: 'VIDEO', episodes }
  }
}

describe('playableSubtitles', () => {
  it('shows the one the author marked as default first, otherwise the first one', () => {
    const marked = playableSubtitles([subtitle('a', { label: '英文' }), subtitle('b', { label: '中文', defaultSubtitle: true })])
    expect(marked.map(item => item.label)).toEqual(['中文', '英文'])

    // 老站迁来的字幕都没标默认：照作者的顺序，第一条开播就显示
    const unmarked = playableSubtitles([subtitle('a', { label: '中文' }), subtitle('b', { label: '英文' })])
    expect(unmarked.map(item => item.label)).toEqual(['中文', '英文'])
  })

  it('only hands over what the player can load', () => {
    const subtitles = playableSubtitles([
      subtitle('ttml', { format: 'TTML' }),
      subtitle('gone', { source: media('asset-gone', '') }),
      subtitle('ssa', { format: 'SSA', label: '特效字幕' }),
      subtitle('vtt', { format: 'VTT', label: 'WebVTT' })
    ])

    expect(subtitles).toEqual([
      { url: '/subs/ssa.srt', type: 'ass', label: '特效字幕' },
      { url: '/subs/vtt.srt', type: 'vtt', label: 'WebVTT' }
    ])
  })

  it('numbers repeated labels and falls back to the language tag', () => {
    const subtitles = playableSubtitles([subtitle('a'), subtitle('b'), subtitle('c', { label: ' ', languageTag: 'ja' })])
    expect(subtitles.map(item => item.label)).toEqual(['Chinese', 'Chinese 2', 'ja'])
  })
})

describe('video detail episodes', () => {
  it('leaves an unknown episode duration empty instead of 00:00', () => {
    const unknown = episode('2')
    unknown.source = { ...unknown.source, durationMs: null }

    expect(mapContentArticleToVideoDetail(article([episode('1'), unknown])).episodes.map(item => item.duration)).toEqual(['01:00', ''])
  })

  it('gives every episode its own poster and subtitles, and switches them together with the source', () => {
    const detail = mapContentArticleToVideoDetail(article([
      episode('1', { subtitles: [subtitle('a')] }),
      episode('2', { poster: media('poster-2', '/poster-2.jpg'), subtitles: [subtitle('b', { format: 'ASS' })] }),
      episode('3')
    ]))

    expect(detail.player).toMatchObject({ sourceUrl: '/video/1.mp4', posterUrl: '/cover.jpg', subtitles: [{ url: '/subs/a.srt', type: 'srt' }] })

    const second = playerForEpisode(detail.player, detail.episodes[1]!)
    expect(second).toMatchObject({ sourceUrl: '/video/2.mp4', posterUrl: '/poster-2.jpg', subtitles: [{ url: '/subs/b.srt', type: 'ass' }] })

    // 这一集没有字幕：不能沿用上一集的
    const third = playerForEpisode(second, detail.episodes[2]!)
    expect(third).toMatchObject({ sourceUrl: '/video/3.mp4', posterUrl: '/cover.jpg', subtitles: [] })
  })
})
