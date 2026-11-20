import type { GameDetailView } from '../model/game-detail'
import { GAME_PLATFORMS, type GamePlatform } from '../model/game'

/** 游戏页叠在封面上的信息：只取作者填写或资源本身带有的信息，缺的项留空，不拿发布者、发布日期或标签顶替 */
export interface GameInfoSummary {
  /** 资源文件与网盘链接涉及的平台，按固定顺序排列；推断不出的「其他」不列 */
  platforms: GamePlatform[]
  /** 各版本的版本号，按作者排的顺序去重；未标注的版本不列 */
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

/** 有没有可展示的信息 */
export function hasGameInfo(info: GameInfoSummary): boolean {
  return Boolean(info.platforms.length || info.versions.length || info.developer || info.engine || info.releaseDate)
}
