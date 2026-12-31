import type { RecommendedFeedItem } from '../../recommendation/model/recommendation'
import { getGalleryCoverAspectRatio } from './cardLayout'
import { mapContentToGalleryCard } from './feedMappers'
import { normalizeGamePlatforms } from './gameInfo'

export type MixedCardVariant = 'video' | 'literature' | 'game' | 'music' | 'gallery'

/**
 * 盲态（真实作品数据尚未返回）下的中性结构化卡片骨架预设：
 * 仅在全站主流「顶媒 + 标题/摘要/标签/作者统计底栏」最大公约数结构上做温和比例与摘要有无的错落变化，
 * 不预先承诺左图右文书封、黑胶唱盘或 4:5 巨幅纯图块等强语义特化形态，避免数据落地时产生心理预期落差。
 */
export interface NeutralMixedSkeletonPreset {
  mediaKind: 'video' | 'wide'
  hasSummary: boolean
  titleWidthClass: string
  tagsWidthClass: string
}

export interface MixedSkeletonAnatomy {
  variant: MixedCardVariant
  hasReason: boolean
  hasSummary: boolean
  hasTags: boolean
  hasGameSpec: boolean
  hasLiteratureFacts: boolean
  galleryAspectRatio: number
}

export interface MixedSkeletonSlot {
  key: string
  index: number
  item?: RecommendedFeedItem
  showReason: boolean
}

/** 推荐理由顶栏（16px 行高 + 6px 下外边距）占用的固定高度。 */
const RECOMMENDATION_REASON_HEIGHT_PX = 22

const NEUTRAL_PRESETS: readonly NeutralMixedSkeletonPreset[] = [
  { mediaKind: 'video', hasSummary: false, titleWidthClass: 'w-11/12', tagsWidthClass: 'w-1/2' },
  { mediaKind: 'wide', hasSummary: true, titleWidthClass: 'w-4/5', tagsWidthClass: 'w-3/5' },
  { mediaKind: 'video', hasSummary: false, titleWidthClass: 'w-5/6', tagsWidthClass: 'w-2/5' },
  { mediaKind: 'wide', hasSummary: false, titleWidthClass: 'w-3/4', tagsWidthClass: 'w-1/2' },
  { mediaKind: 'video', hasSummary: true, titleWidthClass: 'w-11/12', tagsWidthClass: 'w-3/5' },
  { mediaKind: 'wide', hasSummary: true, titleWidthClass: 'w-4/5', tagsWidthClass: 'w-2/5' }
]

function normalizeSlotIndex(index: number): number {
  const normalized = Math.trunc(Number.isFinite(index) ? index : 0)
  return ((normalized % NEUTRAL_PRESETS.length) + NEUTRAL_PRESETS.length) % NEUTRAL_PRESETS.length
}

/** 按槽位索引解析盲态中性卡片骨架预设。 */
export function resolveNeutralMixedSkeletonPreset(index: number): NeutralMixedSkeletonPreset {
  return NEUTRAL_PRESETS[normalizeSlotIndex(index)]!
}

/** 与 MixedContentCard 严格保持一致的作品类型路由规则。 */
export function resolveMixedCardVariant(type: string | null | undefined): MixedCardVariant {
  const normalized = (type || '').toUpperCase()
  if (normalized === 'VIDEO') return 'video'
  if (normalized === 'LITERATURE') return 'literature'
  if (normalized === 'GAME') return 'game'
  if (normalized === 'MUSIC') return 'music'
  return 'gallery'
}

/** 判断信息流条目是否携带个性化推荐理由。 */
export function hasRecommendationReason(item: RecommendedFeedItem): boolean {
  return Boolean(item.recommendationReason)
}

/** 从已知作品条目提取与真实卡片 1:1 对应的结构化骨架解剖特征。 */
export function resolveItemSkeletonAnatomy(item: RecommendedFeedItem): MixedSkeletonAnatomy {
  const variant = resolveMixedCardVariant(item.type)
  const hasSummary = Boolean(item.summary?.trim())
  const hasTags = item.tags.some(tag => tag.trim().length > 0)
  const hasReason = hasRecommendationReason(item)

  const hasGameSpec = item.preview?.kind === 'GAME' && (
    normalizeGamePlatforms(item.preview.platforms).length > 0
    || Boolean(item.preview.engine?.trim())
  )

  const hasLiteratureFacts = item.preview?.kind === 'LITERATURE' && (
    Boolean(item.preview.wordCount && item.preview.wordCount > 0)
    || Boolean(item.preview.readingMinutes && item.preview.readingMinutes > 0)
  )

  const galleryAspectRatio = variant === 'gallery'
    ? getGalleryCoverAspectRatio(mapContentToGalleryCard(item))
    : 16 / 9

  return {
    variant,
    hasReason,
    hasSummary,
    hasTags,
    hasGameSpec,
    hasLiteratureFacts,
    galleryAspectRatio
  }
}

/** 按与 MasonryGrid 一致的断点表解析当前容器宽度对应的列数。 */
export function pickMasonryColumns(
  width: number,
  breakpoints: ReadonlyArray<{ minWidth: number, columns: number }>
): number {
  for (const breakpoint of breakpoints) {
    if (width >= breakpoint.minWidth) return breakpoint.columns
  }
  return 1
}

/**
 * 估算单张混合骨架卡片在给定列宽下的像素高度，供横向最矮列分轨算法与 MasonryGrid 保持相同的落列顺序。
 */
export function estimateMixedSkeletonHeight(options: {
  index: number
  item?: RecommendedFeedItem
  showReason?: boolean
  columnWidth?: number
}): number {
  const colWidth = Math.max(160, options.columnWidth ?? 300)

  if (options.item) {
    const anatomy = resolveItemSkeletonAnatomy(options.item)
    const reasonOffset = anatomy.hasReason ? RECOMMENDATION_REASON_HEIGHT_PX : 0

    switch (anatomy.variant) {
      case 'video':
        return reasonOffset
          + (colWidth * 9) / 16
          + 8
          + 24
          + 20
          + (anatomy.hasSummary ? 46 : 0)
          + (anatomy.hasTags ? 30 : 0)
          + 26
      case 'game':
        return reasonOffset
          + 32
          + Math.max(80, (colWidth - 32) / 2)
          + (anatomy.hasGameSpec ? 29 : 0)
          + 12
          + 20
          + (anatomy.hasSummary ? 46 : 0)
          + (anatomy.hasTags ? 30 : 0)
          + 26
      case 'music':
        return reasonOffset
          + 20
          + 108
          + 14
          + (anatomy.hasSummary ? 46 : 0)
          + (anatomy.hasTags ? 30 : 0)
          + 24
      case 'literature': {
        const textColumnHeight = 20
          + (anatomy.hasSummary ? 44 : 0)
          + (anatomy.hasLiteratureFacts ? 20 : 0)
          + (anatomy.hasTags ? 30 : 0)
          + 24
        return reasonOffset + 24 + Math.max(139, textColumnHeight)
      }
      case 'gallery':
        return reasonOffset + colWidth / anatomy.galleryAspectRatio
    }
  }

  const preset = resolveNeutralMixedSkeletonPreset(options.index)
  const reasonOffset = options.showReason ? RECOMMENDATION_REASON_HEIGHT_PX : 0
  if (preset.mediaKind === 'video') {
    return reasonOffset + (colWidth * 9) / 16 + 8 + 24 + 20 + (preset.hasSummary ? 46 : 0) + 30 + 26
  }
  return reasonOffset + 32 + Math.max(80, (colWidth - 32) / 2) + 12 + 20 + (preset.hasSummary ? 46 : 0) + 30 + 26
}

/**
 * 将骨架槽位按与 MasonryGrid 完全一致的横向贪心最矮列规则分配至各列轨道，
 * 消除 CSS Multi-column 纵向先灌满第 1 列导致的卡片坐标错位。
 */
export function distributeMixedSkeletonTracks(
  slots: readonly MixedSkeletonSlot[],
  columns: number,
  gap: number,
  columnWidth = 300
): MixedSkeletonSlot[][] {
  const safeCols = Math.max(1, Math.floor(columns))
  const tracks: MixedSkeletonSlot[][] = Array.from({ length: safeCols }, () => [])
  const heights = new Array<number>(safeCols).fill(0)

  for (const slot of slots) {
    let targetCol = 0
    for (let col = 1; col < safeCols; col++) {
      if (heights[col]! < heights[targetCol]!) {
        targetCol = col
      }
    }
    tracks[targetCol]!.push(slot)
    // MasonryGrid 单元格建立独立布局上下文，包含卡片自身 mb-3 (12px) 与行间距 gap。
    const cardHeight = estimateMixedSkeletonHeight({
      index: slot.index,
      item: slot.item,
      showReason: slot.showReason,
      columnWidth
    })
    heights[targetCol]! += cardHeight + 12 + gap
  }

  return tracks
}
