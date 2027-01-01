import type { Ref } from 'vue'
import { createEmptyGameDetail, type GameDetailView } from '../../features/content/model/gameDetail'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/gameDetail'
import { useStandardArticleDetail, type UseStandardArticleDetailOptions } from './useArticleDetail'

export type UseGameDetailOptions = UseStandardArticleDetailOptions<GameDetailView>

/** 游戏详情：共享骨架（useContentDetail）+ 游戏自己的取数与延迟分区（评论、推荐）。 */
export function useGameDetail(id: string | Ref<string>, options: UseGameDetailOptions = {}) {
  return useStandardArticleDetail(id, {
    createEmpty: createEmptyGameDetail,
    mapArticle: mapContentArticleToGameDetail
  }, options)
}
