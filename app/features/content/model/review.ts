/**
 * 后台内容审核：内容列表、待审队列、审核台上的一篇稿件与它的审核记录。
 *
 * 审核的单位与作者提交的单位一致：送审的作品本身（SUBMISSION：首次送审、驳回后重新送审），
 * 或已发布作品送审的修订稿（REVISION：通过即替换线上内容，驳回则线上版本照旧）。
 */
import type { ArticleStatus, ContentArticleDetail, ContentArticleType } from './article'
import type { ContentRevisionStatus } from './draft'

export type ContentReviewSubject = 'SUBMISSION' | 'REVISION'
export type ReviewSubject = ContentReviewSubject

/** 内容管理列表的一行；revisionStatus 为作品修订稿的状态，没有修订稿时为 null */
export interface AdminContentItem {
  id: string
  type: ContentArticleType
  status: ArticleStatus
  title: string
  summary: string | null
  coverUrl: string | null
  authorId: string
  authorUsername: string
  authorNickname: string | null
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  rejectionReason: string | null
  revisionStatus: ContentRevisionStatus | null
  chapterCount?: number | null
  wordCount?: number | null
}

/** 待审队列的一项，先提交的在前。修订稿送审时 title 是修订稿里的标题：审核员看到的就是改后的样子 */
export interface ReviewQueueItem {
  id: string
  subject: ContentReviewSubject
  type: ContentArticleType
  title: string
  authorId: string
  authorUsername: string
  authorNickname: string | null
  coverUrl: string | null
  submittedAt: string
  version: number
  chapterCount?: number | null
  wordCount?: number | null
}

/** submissionCount：作者名下未删除的作品数；rejectedCount：其中处于驳回状态的 */
export interface ReviewAuthor {
  id: string
  username: string
  nickname: string | null
  submissionCount: number
  rejectedCount: number
}

export interface ReviewRevisionState {
  status: ContentRevisionStatus
  submittedAt: string | null
  updatedAt: string
  rejectionReason: string | null
}

/** 作品当前引用的一个媒体文件（审核员修订、替换媒体时用） */
export interface ReviewMediaItem {
  id: string
  role: string
  originalFilename: string | null
  mediaKind: string
  mimeType: string
  byteSize: number
  sha256: string | null
  status: string
  durationMs: number | null
  previewUrl: string
  caption: string | null
  editable: boolean
}

/**
 * 一条审核记录。action：APPROVE、REJECT、REVISE（审核员修订）、TAKE_DOWN（下架退回）、DELETE。
 * revision 为真表示针对的是修订稿（修订稿的通过、驳回）：前后状态都是作品的，不变。
 */
export interface ReviewEvent {
  id: string
  reviewerId: string
  reviewerName: string | null
  action: string
  fromStatus: string
  toStatus: string
  reasonCode: string | null
  reason: string | null
  internalNote: string | null
  createdAt: string
  revision: boolean
}

export interface ContentReviewDetail {
  id: string
  type: ContentArticleType
  status: ArticleStatus
  /** 作品与修订稿共用的版本号：每个审核动作都带着它，作者在审核期间又保存过就报冲突 */
  version: number
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  rejectionReason: string | null
  author: ReviewAuthor
  /** 现在等着审核的是什么；没有待审内容（已发布、草稿、已驳回）时为 null，审核员仍可下架或删除 */
  pending: ContentReviewSubject | null
  revision: ReviewRevisionState | null
  /** 作品当前的内容；送审作品本身时就是送审的内容 */
  current: ContentArticleDetail
  /** 修订稿里的作品；没有修订稿时为 null */
  proposed: ContentArticleDetail | null
  media: ReviewMediaItem[]
  history: ReviewEvent[]
  riskFlags: string[]
}

/** 审核台按章加载的正文：作品当前的这一版（修订稿里改过的章节随详情一起下发） */
export interface ReviewChapter {
  id: string
  title: string
  bodyHtml: string
  wordCount: number
}

export type ReviewDecision = 'approve' | 'reject'

/** 审核员对作品的处置：驳回（审核结论之一）、下架退回、删除，都要写给作者的原因 */
export type ModerationAction = 'reject' | 'takeDown' | 'delete'

/** 与审核记录的 reason_code 一致；每种处置给出各自常见的原因分类 */
export const MODERATION_REASON_CODES: Readonly<Record<ModerationAction, readonly string[]>> = {
  reject: ['CONTENT_QUALITY', 'COPYRIGHT', 'COMMUNITY_RULES', 'MISSING_INFORMATION', 'MEDIA_QUALITY'],
  takeDown: ['COPYRIGHT', 'COMMUNITY_RULES', 'CONTENT_QUALITY', 'MEDIA_QUALITY', 'BROKEN_LINK'],
  delete: ['COPYRIGHT', 'COMMUNITY_RULES', 'SPAM', 'DUPLICATE', 'AUTHOR_REQUEST']
}

export interface ModerationReason {
  reasonCode: string
  reason: string
}

/** 审核的那一份内容：修订稿送审时是修订稿，其余时候是作品当前的内容 */
export function reviewedArticle(detail: ContentReviewDetail): ContentArticleDetail {
  return detail.pending === 'REVISION' && detail.proposed ? detail.proposed : detail.current
}

/**
 * 审核员修订：待审新投稿或线上已发布作品直接修订作品本身；
 * 当已发布作品存在待审修订稿（`pending === 'REVISION'`）时，原位修订待审修订稿且不污染线上公开版本。
 */
export function canReviseAsModerator(detail: ContentReviewDetail): boolean {
  return detail.status === 'IN_REVIEW' || detail.status === 'PUBLISHED'
}

/** 只有已发布的作品可以下架退回 */
export function canTakeDown(detail: ContentReviewDetail): boolean {
  return detail.status === 'PUBLISHED'
}
