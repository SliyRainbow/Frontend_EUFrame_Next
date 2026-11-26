import { useState } from '#imports'
import { safeImageUrl } from '../../utils/safe-url'

export interface LightboxImageItem {
  id: string
  src: string
  alt: string
  thumbnail?: string
  caption?: string
}

export interface ImageLightboxState {
  open: boolean
  title: string
  images: LightboxImageItem[]
  index: number
}

function initialState(): ImageLightboxState {
  return { open: false, title: '', images: [], index: 0 }
}

/**
 * 全站共用的编程式图片灯箱状态（按 Nuxt 请求/应用实例隔离）。
 *
 * 供富文本正文、评论附图等无法在局部模板内重复挂载 `<dialog>` 的场景统一唤起 `ImageLightbox`。
 */
export function useImageLightbox() {
  const lightbox = useState<ImageLightboxState>('image-lightbox', initialState)

  function openImageLightbox(options: { title: string; images: LightboxImageItem[]; index?: number }) {
    const validImages: LightboxImageItem[] = []
    let mappedIndex = 0
    const requestedIndex = options.index ?? 0

    options.images.forEach((item, rawIndex) => {
      const src = safeImageUrl(item.src)
      if (!src) return
      if (rawIndex === requestedIndex) mappedIndex = validImages.length
      const thumbnail = item.thumbnail ? safeImageUrl(item.thumbnail) : undefined
      validImages.push({
        id: item.id || `image-${validImages.length}`,
        src,
        alt: item.alt,
        thumbnail: thumbnail || undefined,
        caption: item.caption
      })
    })

    if (!validImages.length) return
    const clampedIndex = Math.max(0, Math.min(mappedIndex, validImages.length - 1))
    lightbox.value = {
      open: true,
      title: options.title,
      images: validImages,
      index: clampedIndex
    }
  }

  function selectLightboxImage(index: number) {
    if (!lightbox.value.open || !lightbox.value.images.length) return
    const total = lightbox.value.images.length
    const normalized = ((index % total) + total) % total
    lightbox.value = { ...lightbox.value, index: normalized }
  }

  function closeImageLightbox() {
    if (!lightbox.value.open) return
    lightbox.value = initialState()
  }

  return {
    lightbox,
    openImageLightbox,
    selectLightboxImage,
    closeImageLightbox
  }
}
