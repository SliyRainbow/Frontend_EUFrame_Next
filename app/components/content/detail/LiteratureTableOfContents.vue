<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { LiteratureDetailChapter } from '../../../features/content/model/literature-detail'

/**
 * 小说目录：作品页与章节页的目录弹层共用。只列已发布的章节，序号按目录顺序。
 * 按容器宽度分列（作品页两列、弹层里一列），不看视口宽度。
 */
defineProps<{
  articleId: string
  chapters: LiteratureDetailChapter[]
  /** 正在读的章节：高亮并标 aria-current */
  currentChapterId?: string
}>()

const { t, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
</script>

<template>
  <div class="@container">
    <ol data-testid="literature-toc" class="grid gap-x-6 gap-y-1 @xl:grid-cols-2">
      <li v-for="(chapter, index) in chapters" :key="chapter.id">
        <NuxtLink
          :to="`/literature/${articleId}/chapters/${chapter.id}`"
          :data-testid="`literature-toc-${chapter.id}`"
          :aria-current="chapter.id === currentChapterId ? 'page' : undefined"
          class="toc-link flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm"
        >
          <span class="w-8 shrink-0 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ index + 1 }}</span>
          <span class="min-w-0 flex-1 truncate">{{ chapter.title }}</span>
          <span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.chapterWords', { count: numberFormat.format(chapter.wordCount) }) }}</span>
        </NuxtLink>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.toc-link { color: var(--md-sys-color-on-surface); }
.toc-link:hover { background: var(--md-sys-color-surface-container-high); }
.toc-link[aria-current='page'] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
</style>
