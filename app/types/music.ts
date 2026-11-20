export interface MusicTrackData {
  id: string
  rank: number
  title: string
  author: string
  avatarUrl?: string | null
  artist: string
  album: string
  summary: string
  editorRecommendation?: string
  duration: string
  coverHue: number
  coverUrl?: string | null
  tags: string[]
  date: string
  views: string
  likes: string
  showRank?: boolean
}

export interface MusicLyricsSource {
  format: 'plain' | 'lrc'
  content?: string
  url?: string
  offsetMs?: number
}
