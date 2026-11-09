import type { ContentFact } from './content-facts'
import type { ContentRecommendationItem } from '../../../types/content'
import type { MusicLyricsSource } from '../../../types/music'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './article-view'
import { createPlaceholderContentActions } from './article-view'
import type { ArticleTaxonomyTerm } from './content-article'
import type { DownloadResourceGroup } from './content-download'

export interface MusicMediaSource {
  id: string
  title: string
  sourceUrl: string
  duration: string
  fileName: string
  mimeType: string
  downloadUrl?: string
}

export type MusicPlayableItem = MusicMediaSource

export interface MusicDetailDTO {
  id: string
  type: 'MUSIC'
  title: string
  artist: string
  album: string
  publishedAt: string
  views: string
  likes: string
  liked: boolean
  collected: boolean
  description: string
  tags: string[]
  facts?: ContentFact[]
  taxonomy?: ArticleTaxonomyTerm[]
  coverUrl: string
  audioSources: MusicMediaSource[]
  totalDuration?: string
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
    id, type: 'MUSIC', title: '', artist: '', album: '', publishedAt: '', views: '', likes: '',
    liked: false, collected: false, description: '', tags: [], coverUrl: '', audioSources: [],
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: [], lyrics: null, lyricsByTrackId: {}
  }
}
