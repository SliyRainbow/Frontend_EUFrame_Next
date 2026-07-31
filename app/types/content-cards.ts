export interface VisualCardData {
  id: string
  title: string
  author: string
  ago: string
  ratio: '16:9' | '1:1' | '4:5'
  thumbHue: number
  coverUrl?: string | null
}

export interface ReadingCardData {
  id: string
  title: string
  summary: string
  author: string
  words: string
  ago: string
  tags: string[]
  coverUrl?: string | null
}

export interface SocialCardData {
  id: string
  user: string
  avatarHue: number
  ago: string
  title: string
  body: string
  thumbs: number[]
  likes: number
  comments: number
  shares: number
}

export interface ProductCardData {
  id: string
  name: string
  price: string
  sold: number
  ratio: '1:1'
  thumbHue: number
  badge?: 'new' | 'sale'
}

export interface MusicChartData {
  id: string
  name: string
  coverHue: number
  tracks: { title: string; artist: string }[]
}
