import { computed } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { fetchContentTaxonomy, type ContentTaxonomyCatalog, type ContentType } from '../../features/content/api/taxonomy'
import { isSsrCacheRuntime, normalizeApiBaseKey, ssrPublicCache } from '../../utils/ssrPublicCache'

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

function contentTaxonomyCacheKey(apiBase?: string): string {
  return `content-taxonomy:active:${normalizeApiBaseKey(apiBase)}`
}

/**
 * 分类目录共享取数：一次拉取全部主分区的启用子分类，按固定 key 缓存去重，SSR 安全。
 * 服务端复用 30 秒进程内公开缓存与单飞去重，避免每次 SSR 渲染重复请求上游分类接口。
 */
export function useContentTaxonomyCatalog() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { data } = useAsyncData(
    'content-taxonomy',
    () => isSsrCacheRuntime()
      ? ssrPublicCache.getOrLoad(
          contentTaxonomyCacheKey(apiBase),
          () => fetchContentTaxonomy({ activeOnly: true, apiBase })
        )
      : fetchContentTaxonomy({ activeOnly: true, apiBase }),
    { default: () => ({ terms: [] }) }
  )
  const catalog = computed<ContentTaxonomyCatalog>(() => data.value ?? { terms: [] })
  return { catalog }
}
