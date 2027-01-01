import type { Ref } from 'vue'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../features/content/model/musicDetail'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/musicDetail'
import { useStandardArticleDetail, type UseStandardArticleDetailOptions } from './useArticleDetail'

export type UseMusicDetailOptions = UseStandardArticleDetailOptions<MusicDetailDTO>

export function useMusicDetail(id: string | Ref<string>, options: UseMusicDetailOptions = {}) {
  return useStandardArticleDetail(id, {
    createEmpty: createEmptyMusicDetail,
    mapArticle: mapContentArticleToMusicDetail
  }, options)
}
