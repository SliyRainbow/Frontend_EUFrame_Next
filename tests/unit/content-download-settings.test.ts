import { describe, expect, it } from 'vitest'
import { createContentDraft, createVideoEpisode, serializeContentDraft } from '../../app/features/content/model/draft'
import {
  draftDownloadResources,
  extraDownloadAttachments,
  resolveAssetDownloadPolicy,
  updateAssetDownloadPolicy,
  updateBatchAssetDownloadPolicies
} from '../../app/features/content/model/downloadSettings'
import { buildDownloadManifest } from '../../app/features/content/presentation/downloadManifest'
import type { ContentArticleDetail } from '../../app/features/content/model/article'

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
    expect(buildDownloadManifest(article)[0]?.resources).toHaveLength(2)
    expect(buildDownloadManifest(article)[0]?.resources.every(resource => resource.allowed === false)).toBe(true)
  })

  it('defaults standalone work cover to ALLOW and updates inline / batch policies without losing extra attachments', () => {
    const draft = createContentDraft('GALLERY')
    draft.coverAssetId = 'cover-only'
    draft.gallery.images = [
      { assetId: 'img-1', title: 'A', caption: '', altText: '' },
      { assetId: 'img-2', title: 'B', caption: '', altText: '' }
    ]
    draft.downloads = {
      resources: [
        { assetId: 'cover-only', policy: 'PASS' },
        { assetId: 'extra-pdf', policy: 'SIGNIN', filename: 'guide.pdf' }
      ],
      ebookPolicy: 'ALLOW'
    }

    // 独立主封面固定收敛为允许下载（ALLOW），额外附件独立保留
    const initial = draftDownloadResources(draft)
    expect(initial.find(item => item.assetId === 'cover-only')?.policy).toBe('ALLOW')
    expect(extraDownloadAttachments(draft)).toEqual([{ assetId: 'extra-pdf', policy: 'SIGNIN', filename: 'guide.pdf' }])

    // 批量修改图集原图下载条件后，额外附件与独立封面不受影响
    draft.downloads = updateBatchAssetDownloadPolicies(draft, ['img-1', 'img-2'], 'PASS')
    expect(resolveAssetDownloadPolicy(draft.downloads, 'img-1')).toBe('PASS')
    expect(resolveAssetDownloadPolicy(draft.downloads, 'img-2')).toBe('PASS')
    expect(extraDownloadAttachments(draft)).toEqual([{ assetId: 'extra-pdf', policy: 'SIGNIN', filename: 'guide.pdf' }])

    // 单图精细覆盖为禁止下载
    draft.downloads = updateAssetDownloadPolicy(draft, 'img-2', 'DISABLED')
    expect(resolveAssetDownloadPolicy(draft.downloads, 'img-1')).toBe('PASS')
    expect(resolveAssetDownloadPolicy(draft.downloads, 'img-2')).toBe('DISABLED')

    // 删除图集中的某张主图后，不应残留转化为底部额外附加下载附件
    draft.gallery.images = [{ assetId: 'img-1', title: 'A', caption: '', altText: '' }]
    expect(extraDownloadAttachments(draft)).toEqual([{ assetId: 'extra-pdf', policy: 'SIGNIN', filename: 'guide.pdf' }])
  })
})
