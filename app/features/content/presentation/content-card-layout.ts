import type { ContentType } from '../api/content-taxonomy'
import type { GalleryCardData } from '../../../types/content'

/** 图库封面优先采用实际尺寸，并限制极端长宽比；尺寸缺失时使用预览比例。 */
export function getGalleryCoverAspectRatio(data: Pick<GalleryCardData, 'coverWidth' | 'coverHeight' | 'coverUrl' | 'ratio'>): number {
  const width = Number(data.coverWidth)
  const height = Number(data.coverHeight)
  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
    return Math.min(1.8, Math.max(0.65, width / height))
  }
  if (!data.coverUrl) return 4 / 5
  switch (data.ratio) {
    case '1:1': return 1
    case '4:5': return 4 / 5
    default: return 16 / 9
  }
}

/** 搜索与个人主页按内容面板宽度排列作品卡片，保证横排书卡和统计行有足够空间。 */
export const CONTENT_CARD_COLUMNS = [
  { minWidth: 1464, columns: 5 },
  { minWidth: 1168, columns: 4 },
  { minWidth: 872, columns: 3 },
  { minWidth: 576, columns: 2 },
  { minWidth: 0, columns: 1 }
]

/** 音乐首页、分类、榜单和搜索结果共用封面卡片网格，加载骨架采用相同列数。 */
export const MUSIC_CARD_GRID_CLASS = 'content-card-grid'

/** 分区内容流与同类型搜索结果共用布局，骨架与实际卡片使用相同断点。 */
export const CONTENT_CARD_GRID_CLASSES: Record<ContentType, string> = {
  VIDEO: 'content-card-grid',
  MUSIC: MUSIC_CARD_GRID_CLASS,
  GAME: 'content-card-grid',
  LITERATURE: 'content-card-grid',
  GALLERY: 'content-card-grid'
}
