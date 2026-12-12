import type { GameDetailView } from '../model/gameDetail'
import { GAME_PLATFORMS, type GamePlatform } from '../model/game'

/** 游戏平台对应的单色扁平图标映射，供游戏卡片与详情信息卡共享。 */
export const GAME_PLATFORM_ICONS: Record<GamePlatform, string> = {
  WINDOWS: 'i-mdi-microsoft-windows',
  MACOS: 'i-mdi-apple',
  LINUX: 'i-mdi-linux',
  ANDROID: 'i-mdi-android',
  IOS: 'i-mdi-apple-ios',
  WEB: 'i-lucide-globe',
  OTHER: 'i-lucide-package'
}

/** 卡片与信息头统一过滤「其他」并按标准顺序排列支持平台。 */
export function normalizeGamePlatforms(raw?: readonly string[] | null): GamePlatform[] {
  if (!raw?.length) return []
  const present = new Set(raw)
  return GAME_PLATFORMS.filter(platform => platform !== 'OTHER' && present.has(platform))
}

/** 游戏详情关键事实摘要：仅聚合创作者显式填写或发行包关联的元数据，缺失项保持为空值。 */
export interface GameInfoSummary {
  /** 发行包与外部下载链接关联的支持平台集合（按标准枚举顺序排列，过滤未指明平台的 OTHER 项）。 */
  platforms: GamePlatform[]
  /** 按发行顺序去重后的非空版本名称列表。 */
  versions: string[]
  developer: string
  engine: string
  releaseDate: string
}

export function summarizeGameInfo(detail: Pick<GameDetailView, 'releases' | 'developer' | 'engine' | 'releaseDate'>): GameInfoSummary {
  const platforms = new Set<string>(detail.releases.flatMap(release => [...release.packages, ...release.links]).map(item => item.platform))
  return {
    platforms: GAME_PLATFORMS.filter(platform => platform !== 'OTHER' && platforms.has(platform)),
    versions: [...new Set(detail.releases.map(release => release.versionName.trim()).filter(Boolean))],
    developer: detail.developer.trim(),
    engine: detail.engine.trim(),
    releaseDate: detail.releaseDate
  }
}

/** 判断是否存在任意可展示的游戏规格元数据。 */
export function hasGameInfo(info: GameInfoSummary): boolean {
  return Boolean(info.platforms.length || info.versions.length || info.developer || info.engine || info.releaseDate)
}
