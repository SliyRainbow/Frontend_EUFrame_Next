import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import { CONTENT_SECTION_BY_TYPE, useContentTaxonomyCatalog } from './useContentTaxonomyCatalog'
import type { ContentTaxonomyTerm, ContentType } from '../../features/content/api/taxonomy'

/**
 * 解析某内容主分区当前 `?category` 命中的子分类词条（供子分类页头与页面标题使用）。
 */
export function useContentCategory(type: ContentType, key: MaybeRefOrGetter<string>) {
  const { locale } = useI18n()
  const { catalog } = useContentTaxonomyCatalog()
  const section = CONTENT_SECTION_BY_TYPE[type]

  function localizedName(term: ContentTaxonomyTerm): string {
    return locale.value.startsWith('zh') ? term.nameZh : (term.nameEn || term.nameZh)
  }

  const term = computed<ContentTaxonomyTerm | null>(() => {
    const target = toValue(key)
    if (!target) return null
    return (catalog.value?.terms ?? []).find(item => item.articleType === type && item.key === target) ?? null
  })

  const name = computed(() => (term.value ? localizedName(term.value) : ''))
  const description = computed(() => term.value?.description ?? null)
  const active = computed(() => Boolean(toValue(key)))
  const found = computed(() => term.value !== null)

  return { section, term, name, description, active, found }
}
