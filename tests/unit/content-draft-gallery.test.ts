import { describe, expect, it } from 'vitest'
import { mapEditableArticle } from '../../app/features/content/api/content-authoring'
import {
  GALLERY_MAX_IMAGES,
  createContentDraft,
  createGalleryImage,
  serializeContentDraft,
  validateContentDraft
} from '../../app/features/content/model/content-draft'

function galleryDraft() {
  const draft = createContentDraft('GALLERY')
  draft.title = '同人图集'
  return draft
}

describe('gallery drafts', () => {
  it('starts as an empty masonry gallery', () => {
    const draft = createContentDraft('GALLERY')

    expect(draft.gallery).toEqual({ layout: 'MASONRY', images: [] })
  })

  it('allows saving an empty draft but requires an image to submit', () => {
    const draft = galleryDraft()

    expect(validateContentDraft(draft, 'draft').valid).toBe(true)
    expect(validateContentDraft(draft, 'submit').issues).toContainEqual({ path: 'gallery.images', code: 'required' })
  })

  it('rejects images inside the description, duplicate images and over-long text', () => {
    const draft = galleryDraft()
    draft.bodyHtml = '<p>说明<img src="/api/content/media-assets/9/content" alt=""></p>'
    draft.gallery.images = [
      { ...createGalleryImage('301'), caption: '说'.repeat(1001) },
      createGalleryImage('301')
    ]

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'bodyHtml', code: 'image_not_allowed' })
    expect(issues).toContainEqual({ path: 'gallery.images.1.assetId', code: 'duplicate' })
    expect(issues).toContainEqual({ path: 'gallery.images.0.caption', code: 'too_long' })
  })

  it('caps the number of images', () => {
    const draft = galleryDraft()
    draft.gallery.images = Array.from({ length: GALLERY_MAX_IMAGES + 1 }, (_, index) => createGalleryImage(String(index + 1)))

    expect(validateContentDraft(draft, 'draft').issues).toContainEqual({ path: 'gallery.images', code: 'too_many' })
  })

  it('serializes images in display order and keeps ids only for existing images', () => {
    const draft = galleryDraft()
    draft.gallery.layout = 'GRID'
    draft.gallery.images = [
      { ...createGalleryImage('9223372036854775805'), imageId: '41', title: ' 封面图 ' },
      { ...createGalleryImage('302'), altText: ' 一只小马 ' }
    ]

    const payload = serializeContentDraft(draft, 'PUBLISHED')

    expect(payload).toMatchObject({ type: 'GALLERY', status: 'PUBLISHED' })
    expect(payload.gallery).toEqual({
      layout: 'GRID',
      images: [
        { imageId: '41', imageAssetId: '9223372036854775805', position: 0, title: '封面图', caption: '', altText: '' },
        { imageAssetId: '302', position: 1, title: '', caption: '', altText: '一只小马' }
      ]
    })
    expect(payload.video).toBeUndefined()
  })
})

describe('editable gallery articles', () => {
  const base = {
    id: '88',
    type: 'GALLERY',
    status: 'PUBLISHED' as const,
    visibility: 'PUBLIC' as const,
    title: '图集',
    summary: null,
    bodyHtml: '<p>说明</p>',
    rating: 'GENERAL' as const,
    version: 3,
    tags: ['小马'],
    taxonomy: [],
    cover: { id: '501' }
  }

  /** 编辑器载入的是 { article, rejectionReason, revision }；这些用例只关心作品本身 */
  function editable(article: Parameters<typeof mapEditableArticle>[0]['article']) {
    return { article, rejectionReason: null, revision: null }
  }

  it('maps images in position order with their stable ids', () => {
    const draft = mapEditableArticle(editable({
      ...base,
      content: {
        kind: 'GALLERY',
        layoutStyle: 'SLIDESHOW',
        images: [
          { id: '12', position: 1, title: null, caption: '第二张', altText: null, source: { id: '602' } },
          { id: '11', position: 0, title: '第一张', caption: null, altText: '替代文字', source: { id: '601' } }
        ]
      }
    }))

    expect(draft.type).toBe('GALLERY')
    if (draft.type !== 'GALLERY') return
    expect(draft.gallery.layout).toBe('SLIDESHOW')
    expect(draft.gallery.images).toEqual([
      { imageId: '11', assetId: '601', title: '第一张', caption: '', altText: '替代文字' },
      { imageId: '12', assetId: '602', title: '', caption: '第二张', altText: '' }
    ])
    expect(draft.coverAssetId).toBe('501')
  })

  it('opens an unknown legacy layout as masonry instead of failing', () => {
    const draft = mapEditableArticle(editable({ ...base, content: { kind: 'GALLERY', layoutStyle: 'CAROUSEL', images: [] } }))

    expect(draft.type === 'GALLERY' && draft.gallery.layout).toBe('MASONRY')
  })
})
