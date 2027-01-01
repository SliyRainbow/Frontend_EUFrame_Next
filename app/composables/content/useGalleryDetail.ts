import type { Ref } from 'vue'
import { createEmptyGalleryDetail, type GalleryDetailDTO } from '../../features/content/model/galleryDetail'
import { mapContentArticleToGalleryDetail } from '../../features/content/presentation/galleryDetail'
import { useStandardArticleDetail, type UseStandardArticleDetailOptions } from './useArticleDetail'

export type UseGalleryDetailOptions = UseStandardArticleDetailOptions<GalleryDetailDTO>

/** 图集详情：共享骨架（useContentDetail）+ 图集自己的取数与延迟分区（评论、推荐）。 */
export function useGalleryDetail(id: string | Ref<string>, options: UseGalleryDetailOptions = {}) {
  return useStandardArticleDetail(id, {
    createEmpty: createEmptyGalleryDetail,
    mapArticle: mapContentArticleToGalleryDetail
  }, options)
}
