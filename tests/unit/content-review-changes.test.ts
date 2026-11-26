/**
 * 修订稿相对线上版本的改动清单：按 id 对上子项，新加的（没有 id）、删掉的、改过的、顺序变了的分别列出；
 * 小说里带着正文的章节就是改过正文的。
 */
import { describe, expect, it } from 'vitest'
import { summarizeRevisionChanges } from '../../app/features/content/model/content-review-changes'
import type { ArticleTypedContent, ContentArticleDetail, MediaSource } from '../../app/features/content/model/content-article'

function media(id: string): MediaSource {
  return { id, url: `/media/${id}`, mimeType: 'video/mp4', byteSize: 1, durationMs: 1000, width: null, height: null }
}

function article(content: ArticleTypedContent, overrides: Partial<ContentArticleDetail> = {}): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: content.kind, status: 'PUBLISHED', visibility: 'PUBLIC', slug: null,
    title: '标题', summary: '简介', bodyHtml: '<p>正文</p>', rating: 'GENERAL', publishedAt: null,
    updatedAt: '2026-09-27T00:00:00Z', version: 3, tags: ['小马'], taxonomy: [], cover: media('1'), author: null,
    stats: { views: 0, likes: 0, comments: 0, favorites: 0 }, content, ...overrides
  }
}

function episode(id: string, title: string, sourceId = `${id}0`) {
  return { id, title, position: 0, source: media(sourceId), poster: null, subtitles: [] }
}

function chapter(id: string, title: string, bodyHtml?: string) {
  return { id, title, position: 0, wordCount: 1, publishedAt: null, ...(bodyHtml === undefined ? {} : { bodyHtml }) }
}

const termName = (term: { termNameZh: string }) => term.termNameZh

describe('summarizeRevisionChanges', () => {
  it('reports nothing when the revision matches the live version', () => {
    const live = article({ kind: 'VIDEO', episodes: [episode('1', '第一集')] })
    expect(summarizeRevisionChanges(live, structuredClone(live), { termName })).toEqual([])
  })

  it('lists the changed fields of the work itself', () => {
    const live = article({ kind: 'VIDEO', episodes: [] })
    const proposed = article({ kind: 'VIDEO', episodes: [] }, {
      title: '新标题', summary: '新简介', bodyHtml: '<p>新正文</p>', cover: media('2'), tags: ['小马', '同人'],
      rating: 'TEEN', visibility: 'UNLISTED',
      taxonomy: [{ dimensionKey: 'genre', dimensionNameZh: '题材', dimensionNameEn: 'Genre', termId: '7', termKey: 'daily', termNameZh: '日常', termNameEn: 'Daily' }]
    })

    expect(summarizeRevisionChanges(live, proposed, { termName })).toEqual([
      { kind: 'title', before: '标题', after: '新标题' },
      { kind: 'summary' },
      { kind: 'cover' },
      { kind: 'tags', added: ['同人'], removed: [] },
      { kind: 'taxonomy', added: ['日常'], removed: [] },
      { kind: 'rating', before: 'GENERAL', after: 'TEEN' },
      { kind: 'visibility', before: 'PUBLIC', after: 'UNLISTED' },
      { kind: 'body' }
    ])
  })

  it('compares the body the way readers see it: markup the sanitizer rewrites is not a change, new text or images are', () => {
    const live = article({ kind: 'VIDEO', episodes: [] }, {
      bodyHtml: '<h2>资源</h2><div class="dplayer" data-video-url="https://cdn.example/a.mp4"></div><p>下载&nbsp;字幕&amp;说明</p>'
    })
    const resaved = { ...live, bodyHtml: '<h2>资源</h2><p>下载 字幕&amp;说明</p>' }
    expect(summarizeRevisionChanges(live, resaved, { termName })).toEqual([])

    const newImage = { ...live, bodyHtml: '<h2>资源</h2><p>下载 字幕&amp;说明</p><p><img src="/api/content/media-assets/9/content"></p>' }
    const newText = { ...live, bodyHtml: '<h2>资源</h2><p>下载字幕与说明</p>' }
    expect(summarizeRevisionChanges(live, newImage, { termName })).toEqual([{ kind: 'body' }])
    expect(summarizeRevisionChanges(live, newText, { termName })).toEqual([{ kind: 'body' }])
  })

  it('matches episodes by id: new ones have no id, removed ones are gone, changed files count as changes', () => {
    const live = article({ kind: 'VIDEO', episodes: [episode('1', '第一集'), episode('2', '第二集'), episode('3', '第三集')] })
    const proposed = article({ kind: 'VIDEO', episodes: [episode('2', '第二集', '99'), episode('1', '第一集'), episode('', '番外')] })

    expect(summarizeRevisionChanges(live, proposed, { termName })).toEqual([
      { kind: 'items', unit: 'episode', added: ['番外'], removed: ['第三集'], changed: ['第二集'] },
      { kind: 'itemOrder', unit: 'episode' }
    ])
  })

  it('marks novel chapters whose body the revision carries as changed, as well as renamed ones', () => {
    const live = article({ kind: 'LITERATURE', wordCount: 3, readingMinutes: 1, chapters: [chapter('1', '一'), chapter('2', '二'), chapter('3', '三')] })
    const proposed = article({
      kind: 'LITERATURE', wordCount: 3, readingMinutes: 1,
      chapters: [chapter('1', '一', '<p>改过</p>'), chapter('2', '第二章'), chapter('', '四', '<p>新</p>')]
    })

    expect(summarizeRevisionChanges(live, proposed, { termName })).toEqual([
      { kind: 'items', unit: 'chapter', added: ['四'], removed: ['三'], changed: ['一', '第二章'] }
    ])
  })

  it('lists changed work details for the types that have them', () => {
    const release = { id: '11', versionName: '1.0', releaseDate: null, notes: '', position: 0, packages: [], links: [] }
    const live = article({ kind: 'GAME', developer: 'EYPA', engine: 'Godot', releaseDate: null, releases: [release] })
    const proposed = article({
      kind: 'GAME', developer: 'EYPA', engine: 'Unity', releaseDate: '2026-10-01',
      releases: [{ ...release, links: [{ id: '', label: '网盘', platform: 'OTHER', host: 'pan.baidu.com', position: 0, url: 'https://pan.baidu.com/s/1', extractionCode: null }] }]
    })

    expect(summarizeRevisionChanges(live, proposed, { termName })).toEqual([
      { kind: 'details', fields: ['engine', 'releaseDate'] },
      { kind: 'items', unit: 'release', added: [], removed: [], changed: ['1.0'] }
    ])
  })

  it('detects changes to download permissions and external game link download policies', () => {
    const link = {
      id: '71',
      label: '网盘',
      platform: 'WINDOWS' as const,
      host: 'pan.baidu.com',
      position: 0,
      url: 'https://pan.baidu.com/s/1',
      downloadPolicy: 'ALLOW' as const,
      extractionCode: '1234'
    }
    const release = { id: '11', versionName: '1.0', releaseDate: null, notes: '', position: 0, packages: [], links: [link] }
    const live = article(
      { kind: 'GAME', developer: 'EYPA', engine: 'Godot', releaseDate: null, releases: [release] },
      { downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [{ assetId: '10', filename: 'a.zip', kind: 'ARCHIVE', byteSize: 1, policy: 'ALLOW', allowed: true }] } }
    )
    const proposed = article(
      {
        kind: 'GAME',
        developer: 'EYPA',
        engine: 'Godot',
        releaseDate: null,
        releases: [{ ...release, links: [{ ...link, downloadPolicy: 'REPLY' }] }]
      },
      { downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [{ assetId: '10', filename: 'a.zip', kind: 'ARCHIVE', byteSize: 1, policy: 'DISABLED', allowed: false }] } }
    )

    expect(summarizeRevisionChanges(live, proposed, { termName })).toEqual([
      { kind: 'downloads' },
      { kind: 'items', unit: 'release', added: [], removed: [], changed: ['1.0'] }
    ])
  })
})
