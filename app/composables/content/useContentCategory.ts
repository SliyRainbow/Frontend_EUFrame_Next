import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import { CONTENT_SECTION_BY_TYPE, useContentTaxonomyCatalog } from './useContentTaxonomyCatalog'
import type { ContentTaxonomyTerm, ContentType } from '../../features/content/api/content-taxonomy'

/**
 * 解析某分区当前 `?category` 命中的子分类 term（供子分类页头与标题使用）。
 * 复用共享分类目录、无额外请求；名称随 locale 局部化；未命中（无效/已下线）时 found=false、name 为空。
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
    for (const dimension of catalog.value.dimensions) {
      if (dimension.articleType !== type) continue
      const hit = dimension.terms.find(item => item.key === target)
      if (hit) return hit
    }
    return null
  })

  const name = computed(() => (term.value ? localizedName(term.value) : ''))
  const description = computed(() => term.value?.description ?? null)
  const active = computed(() => Boolean(toValue(key)))
  const found = computed(() => term.value !== null)

  return { section, term, name, description, active, found }
}
