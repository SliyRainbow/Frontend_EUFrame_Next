import type { ContentType } from '../api/content-taxonomy'

/** 搜索与个人主页按内容面板宽度排列作品卡片，保证横排书卡和统计行有足够空间。 */
export const CONTENT_CARD_COLUMNS = [
  { minWidth: 1168, columns: 4 },
  { minWidth: 872, columns: 3 },
  { minWidth: 576, columns: 2 },
  { minWidth: 0, columns: 1 }
]

/** 音乐首页、分类、榜单和搜索结果共用封面卡片网格，加载骨架采用相同列数。 */
export const MUSIC_CARD_GRID_CLASS = 'grid items-start grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6'

/** 分区内容流与同类型搜索结果共用布局，骨架与实际卡片使用相同断点。 */
export const CONTENT_CARD_GRID_CLASSES: Record<ContentType, string> = {
  VIDEO: 'grid items-start grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4',
  MUSIC: MUSIC_CARD_GRID_CLASS,
  GAME: 'grid items-start grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4',
  LITERATURE: 'grid items-start grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3',
  GALLERY: 'columns-2 gap-3.5 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6'
}
