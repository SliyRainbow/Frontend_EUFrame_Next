import type { DownloadPolicy } from './downloadSettings'
import { createUuid } from '../../../utils/uuid'
import {
  pushId,
  pushLength,
  pushRequired,
  type ContentDraftValidationIssue,
  type ContentDraftValidationMode
} from './draftRules'
import { GAME_LIMITS, isAllowedLinkHost, linkHost, type GameArchitecture, type GamePlatform } from './game'

/**
 * key 只用于列表渲染：新加的项还没有 id，拿下标当 key 的话，调顺序时正在上传的文件框状态会跟错行。
 * 不提交给后端。
 */
export interface GamePackageDraft {
  key: string
  packageId?: string
  assetId: string
  /** 资源说明，如「本体」「中文语言包」 */
  label: string
  platform: GamePlatform
  architecture: GameArchitecture
}

export interface GameDownloadLinkDraft {
  key: string
  linkId?: string
  label: string
  url: string
  downloadPolicy?: DownloadPolicy
  extractionCode: string
  platform: GamePlatform
}

export interface GameReleaseDraft {
  key: string
  releaseId?: string
  /** 可留空：未标注版本，一个游戏至多一个 */
  versionName: string
  releaseDate: string
  notes: string
  packages: GamePackageDraft[]
  links: GameDownloadLinkDraft[]
}

export type GameShowcaseMediaKind = 'IMAGE' | 'VIDEO'

export interface GameShowcaseMediaDraft {
  key: string
  assetId: string
  kind: GameShowcaseMediaKind
  label: string
}

export interface GameContent {
  developer: string
  engine: string
  /** 首发日期；各版本另有自己的发行日期 */
  releaseDate: string
  media: GameShowcaseMediaDraft[]
  releases: GameReleaseDraft[]
}

export interface GameWritePayload {
  developer: string
  engine: string
  releaseDate?: string
  media: Array<{ assetId: string, position: number, label: string }>
  releases: Array<{
    releaseId?: string
    versionName: string
    releaseDate?: string
    notes: string
    position: number
    packages: Array<{ packageId?: string, assetId: string, label: string, platform: GamePlatform, architecture: GameArchitecture, position: number }>
    links: Array<{ linkId?: string, label: string, url: string, extractionCode: string, downloadPolicy?: DownloadPolicy, platform: GamePlatform, position: number }>
  }>
}

export interface GameValidationContext {
  /** 站点允许的网盘域名；为空时只校验 https，是否放行以后端为准 */
  linkHosts?: readonly string[]
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** 已保存条目使用持久化标识，新条目生成请求间隔离的唯一标识。 */
export function gameDraftKey(kind: 'release' | 'package' | 'link' | 'media', id?: string): string {
  return id ? `${kind}:${id}` : `${kind}:new-${createUuid()}`
}
const EXTRACTION_CODE = /^\S{1,32}$/

export function createGameRelease(): GameReleaseDraft {
  return { key: gameDraftKey('release'), versionName: '', releaseDate: '', notes: '', packages: [], links: [] }
}

export function createGameShowcaseMedia(
  assetId: string,
  kind: GameShowcaseMediaKind = 'IMAGE',
  label = ''
): GameShowcaseMediaDraft {
  return { key: gameDraftKey('media', assetId || undefined), assetId, kind, label }
}

/** 新游戏先给一个空版本：作者直接往里加文件或链接，版本号可以不填 */
export function createGameContent(): GameContent {
  return { developer: '', engine: '', releaseDate: '', media: [], releases: [createGameRelease()] }
}

export function createGamePackage(assetId = ''): GamePackageDraft {
  return { key: gameDraftKey('package'), assetId, label: '', platform: 'OTHER', architecture: 'ANY' }
}

export function createGameDownloadLink(): GameDownloadLinkDraft {
  return { key: gameDraftKey('link'), label: '', url: '', extractionCode: '', platform: 'OTHER' }
}

function pushDate(issues: ContentDraftValidationIssue[], path: string, value: string) {
  if (value.trim() && !ISO_DATE.test(value.trim())) issues.push({ path, code: 'invalid' })
}

function validateLink(link: GameDownloadLinkDraft, path: string, issues: ContentDraftValidationIssue[], linkHosts: readonly string[]) {
  if (link.linkId) pushId(issues, `${path}.linkId`, link.linkId, true)
  pushRequired(issues, `${path}.label`, link.label)
  pushLength(issues, `${path}.label`, link.label, 100)
  const url = link.url.trim()
  if (!url) {
    issues.push({ path: `${path}.url`, code: 'required' })
  } else {
    const host = url.length > 2048 ? null : linkHost(url)
    if (!host) issues.push({ path: `${path}.url`, code: 'invalid' })
    else if (!isAllowedLinkHost(host, linkHosts)) issues.push({ path: `${path}.url`, code: 'host_not_allowed' })
  }
  const code = link.extractionCode.trim()
  if (code && !EXTRACTION_CODE.test(code)) issues.push({ path: `${path}.extractionCode`, code: 'invalid' })
}

/** 规则与后端 GameContentPreparer 一致；提交审核时整部游戏至少要有一个资源（文件或链接） */
export function validateGameContent(
  game: GameContent,
  mode: ContentDraftValidationMode,
  issues: ContentDraftValidationIssue[],
  context: GameValidationContext = {}
) {
  pushLength(issues, 'game.developer', game.developer, 200)
  pushLength(issues, 'game.engine', game.engine, 100)
  pushDate(issues, 'game.releaseDate', game.releaseDate)

  const showcaseMedia = game.media ?? []
  if (showcaseMedia.length > GAME_LIMITS.media) {
    issues.push({ path: 'game.media', code: 'too_many' })
  } else if (showcaseMedia.filter(item => item.kind === 'VIDEO').length > GAME_LIMITS.videos) {
    issues.push({ path: 'game.media', code: 'too_many_videos' })
  }
  const mediaAssets = new Set<string>()
  showcaseMedia.forEach((item, index) => {
    const itemPath = `game.media.${index}`
    pushId(issues, `${itemPath}.assetId`, item.assetId, true)
    const assetId = item.assetId.trim()
    if (assetId && mediaAssets.has(assetId)) issues.push({ path: `${itemPath}.assetId`, code: 'duplicate' })
    if (assetId) mediaAssets.add(assetId)
    pushLength(issues, `${itemPath}.label`, item.label, 100)
  })

  const packages = game.releases.flatMap(release => release.packages)
  const links = game.releases.flatMap(release => release.links)
  if (game.releases.length > GAME_LIMITS.releases || packages.length > GAME_LIMITS.packages) {
    issues.push({ path: 'game.releases', code: 'too_many' })
  }
  if (mode === 'submit' && !packages.length && !links.length) issues.push({ path: 'game.releases', code: 'required' })

  const versionNames = new Set<string>()
  const assets = new Set<string>()
  let unnamed = false
  game.releases.forEach((release, index) => {
    const path = `game.releases.${index}`
    if (release.releaseId) pushId(issues, `${path}.releaseId`, release.releaseId, true)
    const versionName = release.versionName.trim()
    pushLength(issues, `${path}.versionName`, versionName, 64)
    const key = versionName.toLocaleLowerCase()
    if (versionName ? versionNames.has(key) : unnamed) issues.push({ path: `${path}.versionName`, code: 'duplicate' })
    if (versionName) versionNames.add(key)
    else unnamed = true
    pushDate(issues, `${path}.releaseDate`, release.releaseDate)
    pushLength(issues, `${path}.notes`, release.notes, 2000)
    if (release.packages.length > GAME_LIMITS.packagesPerRelease) issues.push({ path: `${path}.packages`, code: 'too_many' })
    if (release.links.length > GAME_LIMITS.linksPerRelease) issues.push({ path: `${path}.links`, code: 'too_many' })

    release.packages.forEach((item, packageIndex) => {
      const itemPath = `${path}.packages.${packageIndex}`
      if (item.packageId) pushId(issues, `${itemPath}.packageId`, item.packageId, true)
      pushId(issues, `${itemPath}.assetId`, item.assetId, true)
      const assetId = item.assetId.trim()
      if (assetId && assets.has(assetId)) issues.push({ path: `${itemPath}.assetId`, code: 'duplicate' })
      assets.add(assetId)
      pushLength(issues, `${itemPath}.label`, item.label, 100)
    })
    release.links.forEach((link, linkIndex) => validateLink(link, `${path}.links.${linkIndex}`, issues, context.linkHosts ?? []))
  })
}

export function serializeGameContent(game: GameContent): GameWritePayload {
  const releaseDate = game.releaseDate.trim()
  return {
    developer: game.developer.trim(),
    engine: game.engine.trim(),
    ...(releaseDate ? { releaseDate } : {}),
    media: (game.media ?? []).map((item, position) => ({
      assetId: item.assetId.trim(),
      position,
      label: item.label.trim()
    })),
    releases: game.releases.map((release, position) => {
      const date = release.releaseDate.trim()
      return {
        ...(release.releaseId ? { releaseId: release.releaseId.trim() } : {}),
        versionName: release.versionName.trim(),
        ...(date ? { releaseDate: date } : {}),
        notes: release.notes.trim(),
        position,
        packages: release.packages.map((item, index) => ({
          ...(item.packageId ? { packageId: item.packageId.trim() } : {}),
          assetId: item.assetId.trim(),
          label: item.label.trim(),
          platform: item.platform,
          architecture: item.architecture,
          position: index
        })),
        links: release.links.map((link, index) => ({
          ...(link.linkId ? { linkId: link.linkId.trim() } : {}),
          label: link.label.trim(),
          url: link.url.trim(),
          extractionCode: link.extractionCode.trim(),
          downloadPolicy: link.downloadPolicy ?? 'ALLOW',
          platform: link.platform,
          position: index
        }))
      }
    })
  }
}
