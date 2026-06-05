export interface VisualCardData {
  id: string
  title: string
  author: string
  ago: string
  ratio: '16:9' | '1:1' | '4:5'
  thumbHue: number
  /** 真实数据带封面时优先用图片，缺省回落到 thumbHue 渐变色块。 */
  coverUrl?: string | null
}

export interface MusicTrackData {
  id: string
  rank: number
  title: string
  artist: string
  album: string
  duration: string
  coverHue: number
  /** 真实数据带封面时优先用图片，缺省回落到 coverHue 渐变色块。 */
  coverUrl?: string | null
}

export interface MusicPlaylistData {
  id: string
  title: string
  curator: string
  plays: string
  coverHue: number
}

export interface MusicChartData {
  id: string
  name: string
  coverHue: number
  tracks: { title: string; artist: string }[]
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

const RATIOS: VisualCardData['ratio'][] = ['16:9', '1:1', '4:5', '16:9', '4:5', '1:1', '16:9', '4:5', '1:1', '16:9']

function visualSet(prefix: string, baseHue: number, count = 10): VisualCardData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    title: `${prefix} 内容卡片 ${i + 1}`,
    author: `User_${i + 1}`,
    ago: `${i + 1} 天前`,
    ratio: RATIOS[i % RATIOS.length]!,
    thumbHue: (baseHue + i * 23) % 360
  }))
}

export function getGallerySamples(): VisualCardData[] {
  return visualSet('图库', 280)
}

export function getMusicPlaylistSamples(): MusicPlaylistData[] {
  const titles = ['今日热门精选', '夜晚解压电子', '华语怀旧金曲', '动漫 OST 合辑', '清晨咖啡轻音', '工作专注白噪']
  const curators = ['官方歌单', '编辑精选', '社区推荐', 'OST 收藏家', '咖啡时光', '专注空间']
  const plays = ['1234 万', '876 万', '4521 万', '2345 万', '987 万', '1567 万']
  return titles.map((title, i) => ({
    id: `music-playlist-${i + 1}`,
    title,
    curator: curators[i]!,
    plays: plays[i]!,
    coverHue: (150 + i * 47) % 360
  }))
}

export function getMusicTrackSamples(): MusicTrackData[] {
  const titles = [
    '夏日的风',
    '城市的夜晚',
    '星河漫游',
    '静止的时光',
    '回忆的轮廓',
    '雨后清晨',
    '光影之间',
    '远方的山',
    '橘色街角',
    '深海呼吸'
  ]
  const artists = ['林夕', '陈奕迅', '周杰伦', '王菲', '李荣浩', '邓紫棋', '毛不易', '薛之谦', '张靓颖', '华晨宇']
  const albums = ['同名专辑', '现场版', '精选合辑', '全新单曲', '经典回顾', '新声代', '夜游记', '光阴的故事', '远行', '深海之约']
  const durations = ['03:42', '04:18', '03:55', '05:12', '04:01', '03:28', '04:36', '05:48', '03:09', '04:22']
  return titles.map((title, i) => ({
    id: `music-track-${i + 1}`,
    rank: i + 1,
    title,
    artist: artists[i]!,
    album: albums[i]!,
    duration: durations[i]!,
    coverHue: (180 + i * 31) % 360
  }))
}

export function getMusicChartSamples(): MusicChartData[] {
  return [
    {
      id: 'chart-hot',
      name: '热歌榜',
      coverHue: 0,
      tracks: [
        { title: '夏日的风', artist: '林夕' },
        { title: '城市的夜晚', artist: '陈奕迅' },
        { title: '星河漫游', artist: '周杰伦' }
      ]
    },
    {
      id: 'chart-new',
      name: '新歌榜',
      coverHue: 210,
      tracks: [
        { title: '静止的时光', artist: '王菲' },
        { title: '回忆的轮廓', artist: '李荣浩' },
        { title: '雨后清晨', artist: '邓紫棋' }
      ]
    },
    {
      id: 'chart-surge',
      name: '飙升榜',
      coverHue: 45,
      tracks: [
        { title: '光影之间', artist: '毛不易' },
        { title: '远方的山', artist: '薛之谦' },
        { title: '橘色街角', artist: '张靓颖' }
      ]
    }
  ]
}

export function getGameSamples(): VisualCardData[] {
  return visualSet('游戏', 30)
}

export function getLiteratureSamples(): ReadingCardData[] {
  const tagPool = [
    ['玄幻', '热血'],
    ['言情', '都市'],
    ['科幻', '未来'],
    ['悬疑', '推理'],
    ['历史', '权谋'],
    ['治愈', '日常'],
    ['武侠', '江湖'],
    ['奇幻', '冒险']
  ]
  return Array.from({ length: 24 }, (_, i) => ({
    id: `literature-${i + 1}`,
    title: `示例书名 ${i + 1}`,
    summary: '这里是示例简介，用于展示阅读型卡片在骨架阶段的视觉效果。',
    author: `作者 ${i + 1}`,
    words: `${(i + 1) * 12}.${i % 10}万字`,
    ago: `${i + 1} 天前更新`,
    tags: tagPool[i % tagPool.length]!,
    // dev mock 用 picsum 拉真实封面，3:4 portrait，seed 固定让每本书每次刷新封面稳定
    coverUrl: `https://picsum.photos/seed/euframe-book-${i + 1}/360/480`
  }))
}

export function getCommunitySamples(): SocialCardData[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `community-${i + 1}`,
    user: `User_${i + 1}`,
    avatarHue: (i * 47) % 360,
    ago: `${i + 1} 小时前`,
    title: `话题示例 ${i + 1}`,
    body: '这里是示例帖子内容，用于展示社区卡片在骨架阶段的视觉效果与排版规范。',
    thumbs: i % 2 === 0 ? [(i * 31) % 360, (i * 53) % 360, (i * 71) % 360] : [],
    likes: 100 + i * 17,
    comments: 20 + i * 3,
    shares: 5 + i
  }))
}

export function getMarketSamples(): ProductCardData[] {
  return Array.from({ length: 8 }, (_, i) => {
    const badge: ProductCardData['badge'] = i % 3 === 0 ? 'new' : i % 3 === 1 ? 'sale' : undefined
    return {
      id: `market-${i + 1}`,
      name: `周边商品示例 ${i + 1}`,
      price: `¥ ${(i + 1) * 39}`,
      sold: 50 + i * 12,
      ratio: '1:1',
      thumbHue: (i * 41) % 360,
      ...(badge ? { badge } : {})
    }
  })
}
