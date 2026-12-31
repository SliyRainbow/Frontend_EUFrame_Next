/**
 * 修订稿相对线上版本改了什么：审核员先看改动清单，再对照两个版本细看。
 *
 * 两边都是作品详情的结构。修订稿里沿用的子项（分集、曲目、图片、版本、章节）带着线上的 id，
 * 新加的子项 id 为空串；按 id 对上之后比较内容，删掉的、新加的、改过的、顺序变了的分别列出。
 */
import type { ArticleTaxonomyTerm, ContentArticleDetail } from './article'

export type ReviewChangeUnit = 'episode' | 'track' | 'image' | 'release' | 'showcase' | 'chapter'

export type ReviewChange
  = | { kind: 'title', before: string, after: string }
    | { kind: 'summary' | 'body' | 'cover' | 'downloads' }
    | { kind: 'rating' | 'visibility', before: string, after: string }
    | { kind: 'tags' | 'taxonomy', added: string[], removed: string[] }
  /** 类型专有的作品信息（专辑信息、图集布局、开发者与引擎等）；fields 为改过的字段名 */
    | { kind: 'details', fields: string[] }
  /** 子项的增删改，名称按修订稿里的写法（删掉的按线上的写法） */
    | { kind: 'items', unit: ReviewChangeUnit, added: string[], removed: string[], changed: string[] }
    | { kind: 'itemOrder', unit: ReviewChangeUnit }

export interface ReviewChangeOptions {
  /** 子分类的显示名：随界面语言 */
  termName: (term: ArticleTaxonomyTerm) => string
}

interface Identified {
  id: string
}

export function summarizeRevisionChanges(
  current: ContentArticleDetail, proposed: ContentArticleDetail, options: ReviewChangeOptions
): ReviewChange[] {
  const changes: ReviewChange[] = []
  if (current.title !== proposed.title) changes.push({ kind: 'title', before: current.title, after: proposed.title })
  if (current.summary.trim() !== proposed.summary.trim()) changes.push({ kind: 'summary' })
  if ((current.cover?.id ?? '') !== (proposed.cover?.id ?? '')) changes.push({ kind: 'cover' })
  pushSetChange(changes, 'tags', current.tags, proposed.tags)
  pushSetChange(changes, 'taxonomy', current.taxonomy.map(options.termName), proposed.taxonomy.map(options.termName))
  if (current.rating !== proposed.rating) changes.push({ kind: 'rating', before: current.rating, after: proposed.rating })
  if (current.visibility !== proposed.visibility) changes.push({ kind: 'visibility', before: current.visibility, after: proposed.visibility })
  if (bodyFingerprint(current.bodyHtml) !== bodyFingerprint(proposed.bodyHtml)) changes.push({ kind: 'body' })
  if ((current.downloads != null || proposed.downloads != null)
    && downloadsFingerprint(current) !== downloadsFingerprint(proposed)) {
    changes.push({ kind: 'downloads' })
  }
  return [...changes, ...typedChanges(current.content, proposed.content)]
}

function downloadsFingerprint(article: ContentArticleDetail): string {
  const ebookPolicy = article.type === 'LITERATURE' ? (article.downloads?.ebookPolicy ?? 'ALLOW') : 'ALLOW'
  const resources = (article.downloads?.resources ?? []).map(item => `${item.assetId}:${item.policy}`)
  return fingerprint([ebookPolicy, resources])
}

function typedChanges(current: ContentArticleDetail['content'], proposed: ContentArticleDetail['content']): ReviewChange[] {
  if (current.kind === 'VIDEO' && proposed.kind === 'VIDEO') {
    return itemChanges('episode', current.episodes, proposed.episodes, episode => episode.title, episode => fingerprint([
      episode.title, episode.source.id, episode.poster?.id,
      episode.subtitles.map(subtitle => [subtitle.languageTag, subtitle.label, subtitle.format, subtitle.defaultSubtitle, subtitle.source.id])
    ]))
  }
  if (current.kind === 'MUSIC' && proposed.kind === 'MUSIC') {
    return [
      ...detailChanges({ albumTitle: [current.albumTitle, proposed.albumTitle], albumArtist: [current.albumArtist, proposed.albumArtist],
        releaseDate: [current.releaseDate, proposed.releaseDate] }),
      ...itemChanges('track', current.tracks, proposed.tracks, track => track.title, track => fingerprint([
        track.title, track.artist, track.discNumber, track.trackNumber, track.source.id, track.cover?.id,
        track.lyrics.map(lyrics => [lyrics.languageTag, lyrics.format, lyrics.contentText, lyrics.source?.id, lyrics.offsetMs, lyrics.defaultLyrics])
      ]))
    ]
  }
  if (current.kind === 'GALLERY' && proposed.kind === 'GALLERY') {
    return [
      ...detailChanges({ layoutStyle: [current.layoutStyle, proposed.layoutStyle] }),
      ...itemChanges('image', current.images, proposed.images, image => image.title, image => fingerprint([
        image.title, image.caption, image.altText, image.source.id
      ]))
    ]
  }
  if (current.kind === 'GAME' && proposed.kind === 'GAME') {
    const curMedia = (current.media ?? []).map(item => ({ id: item.source.id, label: item.label || `#${item.source.id}` }))
    const propMedia = (proposed.media ?? []).map(item => ({ id: item.source.id, label: item.label || `#${item.source.id}` }))
    return [
      ...detailChanges({ developer: [current.developer, proposed.developer], engine: [current.engine, proposed.engine],
        releaseDate: [current.releaseDate, proposed.releaseDate] }),
      ...itemChanges('showcase', curMedia, propMedia, item => item.label, item => fingerprint([item.id, item.label])),
      ...itemChanges('release', current.releases, proposed.releases, release => release.versionName, release => fingerprint([
        release.versionName, release.releaseDate, release.notes,
        release.packages.map(item => [item.label, item.platform, item.architecture, item.source.id]),
        release.links.map(link => [link.label, link.platform, link.url, link.extractionCode, link.downloadPolicy ?? 'ALLOW'])
      ]))
    ]
  }
  if (current.kind === 'LITERATURE' && proposed.kind === 'LITERATURE') {
    // 修订稿里带着正文的章节就是改过正文的（没改的章节正文留在章节表里，不随修订稿下发）
    return itemChanges('chapter', current.chapters, proposed.chapters, chapter => chapter.title,
      chapter => fingerprint([chapter.title, chapter.bodyHtml !== undefined]))
  }
  return []
}

function itemChanges<T extends Identified>(
  unit: ReviewChangeUnit, current: readonly T[], proposed: readonly T[],
  name: (item: T) => string, contentOf: (item: T) => string
): ReviewChange[] {
  const before = new Map(current.map(item => [item.id, item]))
  const kept = proposed.filter(item => item.id && before.has(item.id))
  const keptIds = new Set(kept.map(item => item.id))
  const added = proposed.filter(item => !item.id || !before.has(item.id))
  const removed = current.filter(item => !keptIds.has(item.id))
  const changed = kept.filter(item => contentOf(before.get(item.id)!) !== contentOf(item))
  const changes: ReviewChange[] = []
  if (added.length || removed.length || changed.length) {
    changes.push({ kind: 'items', unit, added: added.map(name), removed: removed.map(name), changed: changed.map(name) })
  }
  const orderBefore = current.filter(item => keptIds.has(item.id)).map(item => item.id)
  if (orderBefore.join() !== kept.map(item => item.id).join()) changes.push({ kind: 'itemOrder', unit })
  return changes
}

function detailChanges(fields: Record<string, [unknown, unknown]>): ReviewChange[] {
  const changed = Object.entries(fields).filter(([, [before, after]]) => (before ?? '') !== (after ?? '')).map(([field]) => field)
  return changed.length ? [{ kind: 'details', fields: changed }] : []
}

function pushSetChange(changes: ReviewChange[], kind: 'tags' | 'taxonomy', current: readonly string[], proposed: readonly string[]) {
  const before = new Set(current)
  const after = new Set(proposed)
  const added = proposed.filter(value => !before.has(value))
  const removed = current.filter(value => !after.has(value))
  if (added.length || removed.length) changes.push({ kind, added, removed })
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }

/**
 * 正文的比较口径：读者看得到的文字（空白合并）与插图、链接的地址。
 * 保存时净化器会去掉老站的嵌入标记、编辑器会重排标签写法，这些读者看不出区别，不算作者改了正文。
 */
function bodyFingerprint(html: string): string {
  const addresses = [...html.matchAll(/\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(match => match[1] ?? match[2])
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (name.startsWith('#')) {
        const code = name[1]?.toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))
        return Number.isFinite(code) ? String.fromCodePoint(code) : entity
      }
      return ENTITIES[name.toLowerCase()] ?? entity
    })
    .replace(/\s+/g, ' ')
    .trim()
  return JSON.stringify([text, addresses])
}

/** 子项内容的比较口径：只看作者能改的字段，媒体按资产 id 比 */
function fingerprint(values: unknown[]): string {
  return JSON.stringify(values, (_, value: unknown) => value === undefined ? null : value)
}
