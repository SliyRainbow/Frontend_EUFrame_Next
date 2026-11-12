import { computed } from 'vue'
import { useRoute } from '#imports'
import type { ContentType } from '../../features/content/api/content-taxonomy'
import { useContentCategory } from './useContentCategory'

/** 分区内容流的分类与排序以路由为准，刷新和前进后退保持相同筛选。 */
export function useContentDiscovery(type: ContentType) {
  const route = useRoute()
  const category = computed(() => typeof route.query.category === 'string' ? route.query.category.trim() : '')
  const sort = computed<ContentDiscoveryOrder>(() => route.query.sort === 'trending' ? 'trending' : route.query.sort === 'latest' ? 'latest' : 'recommended')
  return { ...useContentCategory(type, category), category, sort }
}

export type ContentDiscoveryOrder = 'recommended' | 'latest' | 'trending'
