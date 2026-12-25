import { computed } from 'vue'
import { useI18n } from '#imports'
import { CONTENT_SECTION_BY_TYPE, useContentTaxonomyCatalog } from './useContentTaxonomyCatalog'
import type { ContentType } from '../../features/content/api/taxonomy'
import type { NavigationChild } from '../../types/layout'

/**
 * 按内容主分区生成侧栏子分类子项（`?category=<key>` + `activeQuery` 高亮）。
 * 顶层子分类优先展示；目录为空的分区不产出子项。
 */
export function useContentTaxonomyNav() {
  const { locale } = useI18n()
  const { catalog } = useContentTaxonomyCatalog()

  const childrenByNavKey = computed<Record<string, NavigationChild[]>>(() => {
    const zh = locale.value.startsWith('zh')
    const result: Record<string, NavigationChild[]> = {}

    for (const type of Object.keys(CONTENT_SECTION_BY_TYPE) as ContentType[]) {
      const section = CONTENT_SECTION_BY_TYPE[type]
      const partitionTerms = (catalog.value?.terms ?? []).filter(term => term.articleType === type && term.active)
      const topTerms = partitionTerms.filter(term => term.parentId === null)
      const visibleTerms = topTerms.length > 0 ? topTerms : partitionTerms
      if (!visibleTerms.length) continue

      result[section.navKey] = [
        { key: `${section.navKey}-cat-all`, to: section.path, absentQuery: ['category'], labelKey: 'taxonomy.allCategories' },
        ...visibleTerms.map(term => ({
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
