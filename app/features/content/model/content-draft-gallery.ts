import {
  pushId,
  pushLength,
  type ContentDraftValidationIssue,
  type ContentDraftValidationMode
} from './content-draft-rules'

export type GalleryLayout = 'MASONRY' | 'GRID' | 'SLIDESHOW'

export const GALLERY_LAYOUTS: readonly GalleryLayout[] = ['MASONRY', 'GRID', 'SLIDESHOW']

/** 与后端 GalleryContentPreparer.MAX_IMAGES 一致。 */
export const GALLERY_MAX_IMAGES = 200

export interface GalleryImageDraft {
  imageId?: string
  assetId: string
  title: string
  caption: string
  altText: string
}

export interface GalleryContent {
  layout: GalleryLayout
  images: GalleryImageDraft[]
}

export interface GalleryWritePayload {
  layout: GalleryLayout
  images: Array<{
    imageId?: string
    imageAssetId: string
    position: number
    title: string
    caption: string
    altText: string
  }>
}

export function createGalleryContent(): GalleryContent {
  return { layout: 'MASONRY', images: [] }
}

export function createGalleryImage(assetId: string): GalleryImageDraft {
  return { assetId, title: '', caption: '', altText: '' }
}

/**
 * 图集有专门的图片展示区，作品说明里不允许再插图（后端同样拒绝），
 * 所以说明里只要出现图片就报在 bodyHtml 上。
 */
export function validateGalleryContent(
  gallery: GalleryContent,
  bodyHtml: string,
  mode: ContentDraftValidationMode,
  issues: ContentDraftValidationIssue[]
) {
  if (/<img\b/i.test(bodyHtml)) issues.push({ path: 'bodyHtml', code: 'image_not_allowed' })
  if (gallery.images.length > GALLERY_MAX_IMAGES) issues.push({ path: 'gallery.images', code: 'too_many' })
  if (mode === 'submit' && gallery.images.length === 0) issues.push({ path: 'gallery.images', code: 'required' })
  const assets = new Set<string>()
  gallery.images.forEach((image, index) => {
    const path = `gallery.images.${index}`
    if (image.imageId) pushId(issues, `${path}.imageId`, image.imageId, true)
    pushId(issues, `${path}.assetId`, image.assetId, true)
    const assetId = image.assetId.trim()
    if (assetId && assets.has(assetId)) issues.push({ path: `${path}.assetId`, code: 'duplicate' })
    assets.add(assetId)
    pushLength(issues, `${path}.title`, image.title, 200)
    pushLength(issues, `${path}.caption`, image.caption, 1000)
    pushLength(issues, `${path}.altText`, image.altText, 300)
  })
}

export function serializeGalleryContent(gallery: GalleryContent): GalleryWritePayload {
  return {
    layout: gallery.layout,
    images: gallery.images.map((image, position) => ({
      ...(image.imageId ? { imageId: image.imageId.trim() } : {}),
      imageAssetId: image.assetId.trim(),
      position,
      title: image.title.trim(),
      caption: image.caption.trim(),
      altText: image.altText.trim()
    }))
  }
}
