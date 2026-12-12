import type { ContentRecommendationItem } from '../../../types/content'
import type { MusicLyricsSource } from '../../../types/music'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './articleView'
import { createPlaceholderContentActions } from './articleView'
import type { ArticleTaxonomyTerm } from './article'
import type { DownloadResourceGroup } from './download'

export interface MusicMediaSource {
  id: string
  title: string
  sourceUrl: string
  duration: string
  fileName: string
  mimeType: string
  downloadUrl?: string
  /** 单曲独立署名艺人；未单独填写时为空，播放端自动回退专辑艺人。 */
  artist?: string
  /** 单曲独立封面地址；未单独上传时为空，播放端自动回退作品封面。 */
  coverUrl?: string
}

export type MusicPlayableItem = MusicMediaSource

export interface MusicDetailDTO {
  id: string
  type: 'MUSIC'
  title: string
  artist: string
  album: string
  releaseDate?: string
  publishedAt: string
  views: string
  likes: string
  liked: boolean
  collected: boolean
  summary: string
  description: string
  tags: string[]
  taxonomy?: ArticleTaxonomyTerm[]
  coverUrl: string
  audioSources: MusicMediaSource[]
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  recommendations: ContentRecommendationItem[]
  lyrics: MusicLyricsSource | null
  lyricsByTrackId: Record<string, MusicLyricsSource>
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyMusicDetail(id: string): MusicDetailDTO {
  return {
    id, type: 'MUSIC', title: '', artist: '', album: '', releaseDate: '', publishedAt: '', views: '', likes: '',
    liked: false, collected: false, summary: '', description: '', tags: [], coverUrl: '', audioSources: [],
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: [], lyrics: null, lyricsByTrackId: {}
  }
}
