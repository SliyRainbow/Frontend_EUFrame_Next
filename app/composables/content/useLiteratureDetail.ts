import type { Ref } from 'vue'
import { createEmptyLiteratureDetail, type LiteratureDetailDTO } from '../../features/content/model/literatureDetail'
import { mapContentArticleToLiteratureDetail } from '../../features/content/presentation/literatureDetail'
import { useStandardArticleDetail, type UseStandardArticleDetailOptions } from './useArticleDetail'

export type UseLiteratureDetailOptions = UseStandardArticleDetailOptions<LiteratureDetailDTO>

export function useLiteratureDetail(id: string | Ref<string>, options: UseLiteratureDetailOptions = {}) {
  return useStandardArticleDetail(id, {
    createEmpty: createEmptyLiteratureDetail,
    mapArticle: mapContentArticleToLiteratureDetail
  }, options)
}
