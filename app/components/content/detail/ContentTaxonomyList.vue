<script setup lang="ts">
/**
 * 详情页正文区块里的分类（如视频分区、游戏类型），放在标签前面，各类详情页同一种样式。
 * 点开回到作品所在的分区并按这个分类筛选。
 */
import { useI18n } from '#imports'
import type { ArticleTaxonomyTerm } from '../../../features/content/model/content-article'

defineProps<{
  terms: ArticleTaxonomyTerm[]
  /** 作品所在分区的列表页，如 /video、/games */
  sectionPath: string
}>()
const { locale } = useI18n()

function termLabel(term: ArticleTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.termNameZh : (term.termNameEn || term.termNameZh)
}
</script>

<template>
  <ul class="flex flex-wrap gap-2">
    <li v-for="term in terms" :key="term.termId" class="min-w-0 max-w-full">
      <NuxtLink :to="{ path: sectionPath, query: { category: term.termKey } }" class="inline-flex max-w-full rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1.5 text-sm font-medium text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
        <span class="truncate">{{ termLabel(term) }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
