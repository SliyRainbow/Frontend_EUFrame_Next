/**
 * 投稿草稿：作品通用字段 + 按品类的内容。
 *
 * 本文件是草稿模型的统一入口（类型、创建、校验、序列化），各品类的细节在 content-draft-<品类>.ts，
 * 这里只做通用字段与按 type 分派。新增品类时 ContentDraft 联合类型加一支，下面三个 switch 会逼着补齐。
 */
import { serializeDownloadSettings, type ContentDownloadSettings } from './downloadSettings'
import { pushId, pushLength, pushRequired, type ContentDraftValidationIssue, type ContentDraftValidationMode } from './draftRules'
import { createGalleryContent, serializeGalleryContent, validateGalleryContent, type GalleryContent, type GalleryWritePayload } from './galleryDraft'
import {
  carryOverLiteratureState,
  createLiteratureContent,
  literatureSnapshot,
  serializeLiteratureContent,
  validateLiteratureContent,
  type LiteratureContent,
  type LiteratureWritePayload
} from './literatureDraft'
import { createGameContent, serializeGameContent, validateGameContent, type GameContent, type GameValidationContext, type GameWritePayload } from './gameDraft'
import { createMusicContent, serializeMusicContent, validateMusicContent, type MusicContent, type MusicWritePayload } from './musicDraft'
import { createVideoContent, serializeVideoContent, validateVideoContent, type VideoContent, type VideoWritePayload } from './videoDraft'

export type { ContentDraftValidationIssue } from './draftRules'
export {
  SUBTITLE_LANGUAGE_CODES,
  createVideoEpisode,
  createVideoSubtitle,
  inferSubtitleMetadataFromFilename,
  type SubtitleFormat,
  type SubtitleLanguageCode,
  type VideoEpisodeDraft,
  type VideoSubtitleDraft
} from './videoDraft'
export {
  createMusicTrack,
  inferLyricsFormatFromFilename,
  type LyricsFormat,
  type MusicLyricsDraft,
  type MusicTrackDraft
} from './musicDraft'
export { GALLERY_LAYOUTS, GALLERY_MAX_IMAGES, createGalleryImage, type GalleryImageDraft, type GalleryLayout } from './galleryDraft'
export {
  createGameDownloadLink,
  createGamePackage,
  createGameRelease,
  createGameShowcaseMedia,
  gameDraftKey,
  type GameContent,
  type GameDownloadLinkDraft,
  type GamePackageDraft,
  type GameReleaseDraft,
  type GameShowcaseMediaDraft,
  type GameShowcaseMediaKind
} from './gameDraft'
export { createLiteratureChapter, type LiteratureChapterDraft, type LiteratureContent } from './literatureDraft'

export type ContentDraftType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
export type ContentDraftStatus = 'DRAFT' | 'IN_REVIEW' | 'REJECTED' | 'PUBLISHED' | 'ARCHIVED'
export type ContentWriteStatus = 'DRAFT' | 'PUBLISHED'
export type ContentVisibility = 'PUBLIC' | 'MEMBERS_ONLY' | 'PRIVATE' | 'UNLISTED'
export type ContentRating = 'GENERAL' | 'TEEN' | 'ADULT'
export type ContentRevisionStatus = 'DRAFT' | 'IN_REVIEW' | 'REJECTED'

/**
 * 已发布作品的修订稿：作者的改动存在这里，审核通过前读者看到的仍是线上版本。
 *
 * @property rejectionReason 审核员驳回这次修改的原因，只有驳回时有
 */
export interface ContentRevisionState {
  status: ContentRevisionStatus
  rejectionReason: string | null
  submittedAt: string | null
  updatedAt: string
}

/**
 * 审核给作者的反馈，只读：保存时不回传，随每次载入更新。
 *
 * @property rejectionReason 作品被驳回、或被下架退回的原因
 * @property revision        修订稿的情况，没有修订稿时为 null
 */
export interface ContentReviewState {
  rejectionReason: string | null
  revision: ContentRevisionState | null
}

/** 已开放投稿的品类，顺序即类型选择页的展示顺序。 */
export const CONTENT_DRAFT_TYPES: readonly ContentDraftType[] = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME']

export function isContentDraftType(value: unknown): value is ContentDraftType {
  return typeof value === 'string' && (CONTENT_DRAFT_TYPES as readonly string[]).includes(value)
}

interface ContentDraftBase {
  id: string | null
  version: number
  status: ContentDraftStatus
  visibility: ContentVisibility
  rating: ContentRating
  title: string
  summary: string
  bodyHtml: string
  downloads?: ContentDownloadSettings
  coverAssetId: string
  tags: string[]
  /** 选中的子分类 term id（字符串，与其它 id 字段一致；后端按 type 与维度模式校验）。 */
  taxonomyTermIds: string[]
  review: ContentReviewState
}

export interface VideoContentDraft extends ContentDraftBase {
  type: 'VIDEO'
  video: VideoContent
}

export interface MusicContentDraft extends ContentDraftBase {
  type: 'MUSIC'
  music: MusicContent
}

export interface GalleryContentDraft extends ContentDraftBase {
  type: 'GALLERY'
  gallery: GalleryContent
}

export interface GameContentDraft extends ContentDraftBase {
  type: 'GAME'
  game: GameContent
}

/** 小说：作品正文是作品介绍，章节随作品一起保存、提交、审核 */
export interface LiteratureContentDraft extends ContentDraftBase {
  type: 'LITERATURE'
  literature: LiteratureContent
}

export type ContentDraft = VideoContentDraft | MusicContentDraft | LiteratureContentDraft | GalleryContentDraft | GameContentDraft

/** 校验时需要的站点配置（如允许的网盘域名），由编辑器从公开站点设置里带进来 */
export type ContentDraftValidationContext = GameValidationContext

export interface ContentDraftValidationResult {
  valid: boolean
  issues: ContentDraftValidationIssue[]
}

export interface ContentArticleWriteRequest {
  type: ContentDraftType
  status: ContentWriteStatus
  visibility: ContentVisibility
  rating: ContentRating
  title: string
  summary: string
  bodyHtml: string
  downloads?: ContentDownloadSettings
  coverAssetId?: string
  tags: string[]
  taxonomyTermIds: string[]
  video?: VideoWritePayload
  music?: MusicWritePayload
  gallery?: GalleryWritePayload
  game?: GameWritePayload
  literature?: LiteratureWritePayload
}

function baseDraft(): ContentDraftBase {
  return {
    id: null,
    version: 0,
    status: 'DRAFT',
    visibility: 'PUBLIC',
    rating: 'GENERAL',
    title: '',
    summary: '',
    bodyHtml: '',
    downloads: { resources: [], ebookPolicy: 'ALLOW' },
    coverAssetId: '',
    tags: [],
    taxonomyTermIds: [],
    review: { rejectionReason: null, revision: null }
  }
}

/** @property firstChapterTitle 新小说自带的第一章的标题（页面按语言给出，如「第 1 章」） */
export interface CreateContentDraftOptions {
  firstChapterTitle?: string
}

export function createContentDraft(type: 'VIDEO'): VideoContentDraft
export function createContentDraft(type: 'MUSIC'): MusicContentDraft
export function createContentDraft(type: 'GALLERY'): GalleryContentDraft
export function createContentDraft(type: 'GAME'): GameContentDraft
export function createContentDraft(type: 'LITERATURE', options?: CreateContentDraftOptions): LiteratureContentDraft
export function createContentDraft(type: ContentDraftType, options?: CreateContentDraftOptions): ContentDraft
export function createContentDraft(type: ContentDraftType, options: CreateContentDraftOptions = {}): ContentDraft {
  switch (type) {
    case 'VIDEO': return { ...baseDraft(), type, video: createVideoContent() }
    case 'MUSIC': return { ...baseDraft(), type, music: createMusicContent() }
    case 'GALLERY': return { ...baseDraft(), type, gallery: createGalleryContent() }
    case 'GAME': return { ...baseDraft(), type, game: createGameContent() }
    case 'LITERATURE': return { ...baseDraft(), type, literature: createLiteratureContent(options.firstChapterTitle) }
  }
}

function validateCommon(draft: ContentDraft, issues: ContentDraftValidationIssue[]) {
  pushRequired(issues, 'title', draft.title)
  pushLength(issues, 'title', draft.title, 200)
  pushLength(issues, 'summary', draft.summary, 500)
  pushLength(issues, 'bodyHtml', draft.bodyHtml, 500_000)
  pushId(issues, 'coverAssetId', draft.coverAssetId, false)
  if (draft.tags.length > 30) issues.push({ path: 'tags', code: 'too_many' })
  const tags = draft.tags.map(tag => tag.trim().toLocaleLowerCase()).filter(Boolean)
  if (new Set(tags).size !== tags.length) issues.push({ path: 'tags', code: 'duplicate' })
  draft.tags.forEach((tag, index) => pushLength(issues, `tags.${index}`, tag, 60))
}

export function validateContentDraft(
  draft: ContentDraft,
  mode: ContentDraftValidationMode = 'draft',
  context: ContentDraftValidationContext = {}
): ContentDraftValidationResult {
  const issues: ContentDraftValidationIssue[] = []
  validateCommon(draft, issues)
  switch (draft.type) {
    case 'VIDEO': validateVideoContent(draft.video, mode, issues); break
    case 'MUSIC': validateMusicContent(draft.music, mode, issues); break
    case 'GALLERY': validateGalleryContent(draft.gallery, draft.bodyHtml, mode, issues); break
    case 'GAME': validateGameContent(draft.game, mode, issues, context); break
    case 'LITERATURE': validateLiteratureContent(draft.literature, mode, issues); break
  }
  return { valid: issues.length === 0, issues }
}

export function normalizeDraftTags(tags: string[]): string[] {
  const seen = new Set<string>()
  return tags.map(tag => tag.trim()).filter((tag) => {
    const key = tag.toLocaleLowerCase()
    if (!tag || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function serializeContentDraft(draft: ContentDraft, status: ContentWriteStatus): ContentArticleWriteRequest {
  const coverAssetId = draft.coverAssetId.trim()
  const common = {
    type: draft.type,
    status,
    visibility: draft.visibility,
    rating: draft.rating,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    downloads: serializeDownloadSettings(draft),
    ...(coverAssetId ? { coverAssetId } : {}),
    tags: normalizeDraftTags(draft.tags),
    taxonomyTermIds: [...new Set((draft.taxonomyTermIds ?? []).filter(id => id && id.trim()))]
  }
  switch (draft.type) {
    case 'VIDEO': return { ...common, video: serializeVideoContent(draft.video) }
    case 'MUSIC': return { ...common, music: serializeMusicContent(draft.music) }
    case 'GALLERY': return { ...common, gallery: serializeGalleryContent(draft.gallery) }
    case 'GAME': return { ...common, game: serializeGameContent(draft.game) }
    case 'LITERATURE': return { ...common, literature: serializeLiteratureContent(draft.literature) }
  }
}

export function cloneContentDraft<T extends ContentDraft>(draft: T): T {
  return JSON.parse(JSON.stringify(draft)) as T
}

/** 判断有没有未保存改动时比较的样子：审核反馈是只读的，小说没改过的已加载正文与没加载一样 */
export function snapshotContentDraft(draft: ContentDraft): string {
  const editable = draft.type === 'LITERATURE' ? { ...draft, literature: literatureSnapshot(draft.literature) } : draft
  return JSON.stringify({ ...editable, review: undefined })
}

function arrayEqual<T>(
  a: readonly T[] | undefined,
  b: readonly T[] | undefined,
  itemEqual: (left: T, right: T) => boolean
): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (!itemEqual(a[index]!, b[index]!)) return false
  }
  return true
}

function stringEqual(a: string, b: string): boolean {
  return a === b
}

function downloadSettingsEqual(a: ContentDownloadSettings | undefined, b: ContentDownloadSettings | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.ebookPolicy !== b.ebookPolicy) return false
  return arrayEqual(a.resources, b.resources, (left, right) =>
    left === right || (
      left.assetId === right.assetId
      && left.policy === right.policy
      && left.filename === right.filename
      && left.attached === right.attached
    ))
}

function videoContentEqual(a: VideoContent, b: VideoContent): boolean {
  if (a === b) return true
  return arrayEqual(a.episodes, b.episodes, (left, right) =>
    left === right || (
      left.episodeId === right.episodeId
      && left.title === right.title
      && left.videoAssetId === right.videoAssetId
      && left.posterAssetId === right.posterAssetId
      && arrayEqual(left.subtitles, right.subtitles, (leftSub, rightSub) =>
        leftSub === rightSub || (
          leftSub.subtitleId === rightSub.subtitleId
          && leftSub.assetId === rightSub.assetId
          && leftSub.languageTag === rightSub.languageTag
          && leftSub.label === rightSub.label
          && leftSub.format === rightSub.format
          && leftSub.defaultSubtitle === rightSub.defaultSubtitle
        ))
    ))
}

function musicContentEqual(a: MusicContent, b: MusicContent): boolean {
  if (a === b) return true
  if (a.albumTitle !== b.albumTitle || a.albumArtist !== b.albumArtist || a.releaseDate !== b.releaseDate) return false
  return arrayEqual(a.tracks, b.tracks, (left, right) =>
    left === right || (
      left.trackId === right.trackId
      && left.title === right.title
      && left.artist === right.artist
      && left.discNumber === right.discNumber
      && left.trackNumber === right.trackNumber
      && left.audioAssetId === right.audioAssetId
      && left.coverAssetId === right.coverAssetId
      && arrayEqual(left.lyrics, right.lyrics, (leftLyric, rightLyric) =>
        leftLyric === rightLyric || (
          leftLyric.lyricsId === rightLyric.lyricsId
          && leftLyric.languageTag === rightLyric.languageTag
          && leftLyric.format === rightLyric.format
          && leftLyric.contentText === rightLyric.contentText
          && leftLyric.sourceAssetId === rightLyric.sourceAssetId
          && leftLyric.offsetMs === rightLyric.offsetMs
          && leftLyric.defaultLyrics === rightLyric.defaultLyrics
        ))
    ))
}

function galleryContentEqual(a: GalleryContent, b: GalleryContent): boolean {
  if (a === b) return true
  if (a.layout !== b.layout) return false
  return arrayEqual(a.images, b.images, (left, right) =>
    left === right || (
      left.imageId === right.imageId
      && left.assetId === right.assetId
      && left.title === right.title
      && left.caption === right.caption
      && left.altText === right.altText
    ))
}

function gameContentEqual(a: GameContent, b: GameContent): boolean {
  if (a === b) return true
  if (a.developer !== b.developer || a.engine !== b.engine || a.releaseDate !== b.releaseDate) return false
  if (!arrayEqual(a.media, b.media, (left, right) =>
    left === right || (
      left.key === right.key
      && left.assetId === right.assetId
      && left.kind === right.kind
      && left.label === right.label
    ))) {
    return false
  }
  return arrayEqual(a.releases, b.releases, (left, right) =>
    left === right || (
      left.key === right.key
      && left.releaseId === right.releaseId
      && left.versionName === right.versionName
      && left.releaseDate === right.releaseDate
      && left.notes === right.notes
      && arrayEqual(left.packages, right.packages, (leftPkg, rightPkg) =>
        leftPkg === rightPkg || (
          leftPkg.key === rightPkg.key
          && leftPkg.packageId === rightPkg.packageId
          && leftPkg.assetId === rightPkg.assetId
          && leftPkg.label === rightPkg.label
          && leftPkg.platform === rightPkg.platform
          && leftPkg.architecture === rightPkg.architecture
        ))
        && arrayEqual(left.links, right.links, (leftLink, rightLink) =>
          leftLink === rightLink || (
            leftLink.key === rightLink.key
            && leftLink.linkId === rightLink.linkId
            && leftLink.label === rightLink.label
            && leftLink.url === rightLink.url
            && leftLink.downloadPolicy === rightLink.downloadPolicy
            && leftLink.extractionCode === rightLink.extractionCode
            && leftLink.platform === rightLink.platform
          ))
    ))
}

function literatureContentEqual(a: LiteratureContent, b: LiteratureContent): boolean {
  if (a === b) return true
  return arrayEqual(a.chapters, b.chapters, (left, right) => {
    if (left === right) return true
    if (left.key !== right.key || left.chapterId !== right.chapterId || left.title !== right.title) return false
    const leftBody = left.chapterId && left.bodyHtml === left.savedBodyHtml ? null : left.bodyHtml
    const rightBody = right.chapterId && right.bodyHtml === right.savedBodyHtml ? null : right.bodyHtml
    return leftBody === rightBody
  })
}

/** 结构化比较两份草稿的可编辑字段是否有差异，语义与 snapshotContentDraft 一致且无需分配 JSON 字符串。 */
export function isContentDraftDirty(current: ContentDraft, baseline: ContentDraft): boolean {
  if (current === baseline) return false
  if (
    current.type !== baseline.type
    || current.id !== baseline.id
    || current.version !== baseline.version
    || current.status !== baseline.status
    || current.visibility !== baseline.visibility
    || current.rating !== baseline.rating
    || current.title !== baseline.title
    || current.summary !== baseline.summary
    || current.bodyHtml !== baseline.bodyHtml
    || current.coverAssetId !== baseline.coverAssetId
  ) {
    return true
  }
  if (!arrayEqual(current.tags, baseline.tags, stringEqual)) return true
  if (!arrayEqual(current.taxonomyTermIds, baseline.taxonomyTermIds, stringEqual)) return true
  if (!downloadSettingsEqual(current.downloads, baseline.downloads)) return true

  switch (current.type) {
    case 'VIDEO': return baseline.type !== 'VIDEO' || !videoContentEqual(current.video, baseline.video)
    case 'MUSIC': return baseline.type !== 'MUSIC' || !musicContentEqual(current.music, baseline.music)
    case 'GALLERY': return baseline.type !== 'GALLERY' || !galleryContentEqual(current.gallery, baseline.gallery)
    case 'GAME': return baseline.type !== 'GAME' || !gameContentEqual(current.game, baseline.game)
    case 'LITERATURE': return baseline.type !== 'LITERATURE' || !literatureContentEqual(current.literature, baseline.literature)
  }
}

/**
 * 保存后从服务端取回的草稿接上本地才有的状态（小说已打开的正文、章节的本地标识），
 * 其余品类的草稿完全由服务端的为准。
 */
export function carryOverLocalDraftState(latest: ContentDraft, saved: ContentDraft): ContentDraft {
  if (latest.type !== 'LITERATURE' || saved.type !== 'LITERATURE') return latest
  return { ...latest, literature: carryOverLiteratureState(latest.literature, saved.literature) }
}
