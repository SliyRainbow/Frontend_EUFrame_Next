import { describe, expect, it } from 'vitest'
import { createContentDraft, createVideoEpisode, serializeContentDraft } from '../../app/features/content/model/content-draft'
import { draftDownloadResources } from '../../app/features/content/model/content-download-settings'
import { buildDownloadManifest } from '../../app/features/content/presentation/content-download-manifest'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

describe('resource download settings', () => {
  it('deduplicates repeated files and keeps conditions and independent attachments out of the body', () => {
    const draft = createContentDraft('VIDEO')
    draft.video.episodes.push({ ...createVideoEpisode(), videoAssetId: '42' })
    draft.coverAssetId = '42'
    draft.downloads = { resources: [{ assetId: '42', policy: 'PASS' }, { assetId: '43', policy: 'REPLY', filename: 'extra.zip' }], ebookPolicy: 'ALLOW' }
    const candidates = draftDownloadResources(draft)
    expect(candidates).toHaveLength(2)
    expect(candidates.find(item => item.assetId === '43')?.attached).toBe(true)
    const request = serializeContentDraft(draft, 'DRAFT')
    expect(request.downloads?.resources).toEqual([{ assetId: '42', policy: 'PASS' }, { assetId: '43', policy: 'REPLY' }])
    expect(request.bodyHtml).toBe('')
    expect(JSON.stringify(request.downloads)).not.toContain('filename')
  })

  it('projects permissions into the existing download dialog without inventing file URLs', () => {
    const article = {
      id: '678', cover: null,
      content: { kind: 'VIDEO', episodes: [{ title: 'Episode', position: 0, source: { id: '42', byteSize: 100 }, poster: null, subtitles: [] }] },
      downloads: { resources: [
        { assetId: '42', filename: 'video.mp4', kind: 'VIDEO', byteSize: 100, policy: 'PASS', allowed: false },
        { assetId: '43', filename: 'extra.zip', kind: 'ARCHIVE', byteSize: 50, policy: 'ALLOW', allowed: true }
      ], ebookPolicy: 'DISABLED', ebookAllowed: false }
    } as ContentArticleDetail
    const manifest = buildDownloadManifest(article)
    expect(manifest[0]?.resources[0]).toMatchObject({ assetId: '42', articleId: '678', policy: 'PASS', allowed: false })
    expect(manifest[1]?.resources[0]).toMatchObject({ assetId: '43', labelText: 'extra.zip', allowed: true })
    expect(JSON.stringify(manifest)).not.toContain('/content')
    article.downloads!.resources = []
    expect(buildDownloadManifest(article)).toEqual([])
  })

  it('keeps ebook export permission independent from public chapter reading', () => {
    const article = { id: '1', cover: null, content: { kind: 'LITERATURE', chapters: [{}] },
      downloads: { resources: [], ebookPolicy: 'DISABLED', ebookAllowed: false } } as unknown as ContentArticleDetail
    expect(buildDownloadManifest(article)[0]?.resources).toHaveLength(3)
    expect(buildDownloadManifest(article)[0]?.resources.every(resource => resource.allowed === false)).toBe(true)
  })
})
