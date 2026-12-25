/**
 * 小说：章节按目录顺序排列，随作品一起保存、提交、审核——一次提交就是一次审核。
 *
 * 长篇的正文按需加载：编辑器打开作品时只带目录，作者打开某一章才去取那一章的正文（bodyHtml 从 null 变成字符串）。
 * 保存时只回传新章节与改过正文的章节，其余章节不带正文，服务端沿用它现在的正文。
 */
import { createUuid } from '../../../utils/uuid'
import { pushLength, pushRequired, type ContentDraftValidationIssue, type ContentDraftValidationMode } from './draftRules'

/** 与后端 LiteratureContentPreparer 一致 */
export const LITERATURE_MAX_CHAPTERS = 2000
export const LITERATURE_CHAPTER_MAX_TITLE = 200
export const LITERATURE_CHAPTER_MAX_BODY = 500_000

export interface LiteratureChapterDraft {
  /** 编辑器里的稳定标识：列表的 key、正在编辑哪一章都认它；新章节保存后有了 id，它也不变 */
  key: string
  /** 已有章节的 id，新章节为空串 */
  chapterId: string
  title: string
  /** 正文；还没加载时为 null（保存时不回传，沿用服务端的正文） */
  bodyHtml: string | null
  /** 正文加载（或上次保存）时的样子：bodyHtml 与它相同就算没改过 */
  savedBodyHtml: string | null
  /** 服务端算的字数：正文还没加载时显示它 */
  wordCount: number
  /** 这一章首次对读者可见的时间，没发布过为 null */
  publishedAt: string | null
}

export interface LiteratureContent {
  chapters: LiteratureChapterDraft[]
}

export interface LiteratureWritePayload {
  chapters: Array<{ chapterId?: string, title: string, bodyHtml?: string }>
}

/** 已保存章节使用持久化标识，新章节生成请求间隔离的唯一标识。 */
export function literatureChapterKey(chapterId?: string): string {
  return chapterId ? `chapter:${chapterId}` : `chapter:new-${createUuid()}`
}

export function createLiteratureChapter(title: string): LiteratureChapterDraft {
  return {
    key: literatureChapterKey(), chapterId: '', title, bodyHtml: '', savedBodyHtml: null, wordCount: 0, publishedAt: null
  }
}

/** 新小说直接给一章：短篇写完这一章就能提交，长篇接着往后加 */
export function createLiteratureContent(firstChapterTitle = ''): LiteratureContent {
  return { chapters: [createLiteratureChapter(firstChapterTitle)] }
}

/** 正文的纯文字：去掉标签，实体按一个字符算（&nbsp; 是空白） */
function plainText(bodyHtml: string): string {
  return bodyHtml.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, '_')
}

/** 正文里除了标签与空白还有没有东西：插图也算内容 */
function hasBodyContent(bodyHtml: string): boolean {
  return /<img\b/i.test(bodyHtml) || plainText(bodyHtml).trim().length > 0
}

/** 编辑时的字数估算，与后端 LiteratureWordCount 同一口径（不计空白的字符数）；准确字数以保存后服务端算的为准 */
export function estimateLiteratureWordCount(bodyHtml: string): number {
  const text = plainText(bodyHtml).replace(/\s+/gu, '')
  // 按码点计：一个增补平面字符（生僻字、表情）占两个 UTF-16 单元
  const surrogatePairs = text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0
  return text.length - surrogatePairs
}

/** 一章现在的字数：正文加载了按正文现算，没加载沿用服务端的 */
export function literatureChapterWordCount(chapter: LiteratureChapterDraft): number {
  return chapter.bodyHtml === null ? chapter.wordCount : estimateLiteratureWordCount(chapter.bodyHtml)
}

/** 这一章要不要回传正文：新章节总要带上，已有章节只在正文改过时带 */
function changedBody(chapter: LiteratureChapterDraft): string | null {
  if (!chapter.chapterId) return chapter.bodyHtml ?? ''
  return chapter.bodyHtml !== null && chapter.bodyHtml !== chapter.savedBodyHtml ? chapter.bodyHtml : null
}

/**
 * 提交时每章都要有标题与正文。正文还没加载的已有章节，前端看不到它的内容（字数为 0 也可能只有插图），
 * 留给服务端判断——服务端会在报错里点出是哪一章。
 */
export function validateLiteratureContent(
  literature: LiteratureContent,
  mode: ContentDraftValidationMode,
  issues: ContentDraftValidationIssue[]
) {
  if (literature.chapters.length > LITERATURE_MAX_CHAPTERS) issues.push({ path: 'literature.chapters', code: 'too_many' })
  if (mode === 'submit' && !literature.chapters.length) issues.push({ path: 'literature.chapters', code: 'required' })
  literature.chapters.forEach((chapter, index) => {
    const path = `literature.chapters.${index}`
    pushRequired(issues, `${path}.title`, chapter.title)
    pushLength(issues, `${path}.title`, chapter.title, LITERATURE_CHAPTER_MAX_TITLE)
    if (chapter.bodyHtml === null) return
    if (chapter.bodyHtml.length > LITERATURE_CHAPTER_MAX_BODY) issues.push({ path: `${path}.bodyHtml`, code: 'too_long' })
    if (mode === 'submit' && !hasBodyContent(chapter.bodyHtml)) issues.push({ path: `${path}.bodyHtml`, code: 'required' })
  })
}

export function serializeLiteratureContent(literature: LiteratureContent): LiteratureWritePayload {
  return {
    chapters: literature.chapters.map((chapter) => {
      const bodyHtml = changedBody(chapter)
      return {
        ...(chapter.chapterId ? { chapterId: chapter.chapterId } : {}),
        title: chapter.title.trim(),
        ...(bodyHtml === null ? {} : { bodyHtml })
      }
    })
  }
}

/**
 * 判断有没有未保存改动时用的样子：正文加载了但没改过，与没加载一样；加载时的原样不算内容。
 * 否则作者只是点开一章看看，编辑器就会以为改过了。
 */
export function literatureSnapshot(literature: LiteratureContent): unknown {
  return literature.chapters.map(chapter => ({
    key: chapter.key,
    chapterId: chapter.chapterId,
    title: chapter.title,
    bodyHtml: chapter.chapterId && chapter.bodyHtml === chapter.savedBodyHtml ? null : chapter.bodyHtml
  }))
}

/** 加载好一章的正文：它就是这一章的原样，不算改动 */
export function withLoadedBody(chapter: LiteratureChapterDraft, bodyHtml: string): LiteratureChapterDraft {
  return { ...chapter, bodyHtml, savedBodyHtml: bodyHtml }
}

/**
 * 保存后从服务端取回的作品不带（或只带部分）正文：把作者已经打开过的正文与本地标识按目录位置接回去，
 * 刚保存的正文就是新的原样。保存前后目录一一对应（服务端按提交的顺序存），数目对不上就不接，宁可重新加载。
 */
export function carryOverLiteratureState(latest: LiteratureContent, saved: LiteratureContent): LiteratureContent {
  if (latest.chapters.length !== saved.chapters.length) return latest
  return {
    chapters: latest.chapters.map((chapter, index) => {
      const local = saved.chapters[index]
      if (!local || (local.chapterId && local.chapterId !== chapter.chapterId)) return chapter
      if (local.bodyHtml === null) return { ...chapter, key: local.key }
      return { ...chapter, key: local.key, bodyHtml: local.bodyHtml, savedBodyHtml: local.bodyHtml }
    })
  }
}
