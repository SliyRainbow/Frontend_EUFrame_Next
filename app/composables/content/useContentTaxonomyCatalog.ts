import { computed } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { fetchContentTaxonomy, type ContentTaxonomyCatalog, type ContentType } from '../../features/content/api/content-taxonomy'

/**
 * 内容分区 → 侧栏导航 key / 路由 / i18n 标签键的唯一事实源。
 * 侧栏子分类子菜单与子分类页头面包屑都从这里取，避免分区映射在多处硬编码分叉。
 */
export const CONTENT_SECTION_BY_TYPE: Record<ContentType, { navKey: string; path: string; labelKey: string }> = {
  VIDEO: { navKey: 'video', path: '/video', labelKey: 'nav.items.video' },
  MUSIC: { navKey: 'music', path: '/music', labelKey: 'nav.items.music' },
  GALLERY: { navKey: 'gallery', path: '/gallery', labelKey: 'nav.items.gallery' },
  LITERATURE: { navKey: 'literature', path: '/literature', labelKey: 'nav.items.literature' },
  GAME: { navKey: 'games', path: '/games', labelKey: 'nav.items.games' }
}

/**
 * 分类目录的共享取数：一次拉全部维度（activeOnly），按固定 key 缓存/去重。
 * 侧栏子菜单与子分类页头共用同一份数据槽（同 key 命中同缓存），不重复请求、SSR 安全。
 */
export function useContentTaxonomyCatalog() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { data } = useAsyncData(
    'content-taxonomy',
    () => fetchContentTaxonomy({ activeOnly: true, apiBase }),
    { default: () => ({ dimensions: [] }) }
  )
  const catalog = computed<ContentTaxonomyCatalog>(() => data.value ?? { dimensions: [] })
  return { catalog }
}
