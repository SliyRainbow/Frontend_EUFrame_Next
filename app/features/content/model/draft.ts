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

/**
 * 保存后从服务端取回的草稿接上本地才有的状态（小说已打开的正文、章节的本地标识），
 * 其余品类的草稿完全由服务端的为准。
 */
export function carryOverLocalDraftState(latest: ContentDraft, saved: ContentDraft): ContentDraft {
  if (latest.type !== 'LITERATURE' || saved.type !== 'LITERATURE') return latest
  return { ...latest, literature: carryOverLiteratureState(latest.literature, saved.literature) }
}
