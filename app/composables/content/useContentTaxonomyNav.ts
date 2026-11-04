import { computed } from 'vue'
import { useI18n } from '#imports'
import { CONTENT_SECTION_BY_TYPE, useContentTaxonomyCatalog } from './useContentTaxonomyCatalog'
import type { ContentType } from '../../features/content/api/content-taxonomy'
import type { NavigationChild } from '../../types/layout'

/**
 * 按分区生成侧栏子分类子项（与论坛版块子菜单同构：`?category=<key>` + activeQuery 高亮）。
 * 复用共享分类目录、跨页去重；名称随 locale 局部化；目录为空的分区不产出子项。
 */
export function useContentTaxonomyNav() {
  const { locale } = useI18n()
  const { catalog } = useContentTaxonomyCatalog()

  const childrenByNavKey = computed<Record<string, NavigationChild[]>>(() => {
    const zh = locale.value.startsWith('zh')
    const result: Record<string, NavigationChild[]> = {}

    for (const type of Object.keys(CONTENT_SECTION_BY_TYPE) as ContentType[]) {
      const section = CONTENT_SECTION_BY_TYPE[type]
      const terms = catalog.value.dimensions
        .filter(dimension => dimension.articleType === type)
        .flatMap(dimension => dimension.terms)
      if (!terms.length) continue

      result[section.navKey] = [
        { key: `${section.navKey}-cat-all`, to: section.path, absentQuery: ['category'], labelKey: 'taxonomy.allCategories' },
        ...terms.map(term => ({
          key: `${section.navKey}-cat-${term.key}`,
          to: `${section.path}?category=${encodeURIComponent(term.key)}`,
          activeQuery: { category: term.key },
          label: zh ? term.nameZh : (term.nameEn || term.nameZh)
        }))
      ]
    }
    return result
  })

  return { childrenByNavKey }
}
