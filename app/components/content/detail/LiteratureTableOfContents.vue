<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { LiteratureDetailChapter } from '../../../features/content/model/literature-detail'

/**
 * 小说目录：作品页与阅读页目录栏共用。只列已发布的章节，序号按目录顺序。
 * 按容器宽度分列（作品页两列、侧栏里一列），不看视口宽度。
 */
withDefaults(defineProps<{
  articleId: string
  chapters: LiteratureDetailChapter[]
  /** 正在读的章节：高亮并标 aria-current */
  currentChapterId?: string
  /** 阅读页目录只保留章节导航，作品页仍可展示字数。 */
  showWordCount?: boolean
}>(), { currentChapterId: '', showWordCount: true })
const emit = defineEmits<{ select: [chapterId: string] }>()

const { t, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
</script>

<template>
  <div class="@container min-w-0">
    <ol data-testid="literature-toc" class="grid min-w-0 grid-cols-1 gap-x-6 gap-y-1 @xl:grid-cols-2">
      <li v-for="(chapter, index) in chapters" :key="chapter.id" class="min-w-0">
        <NuxtLink
          :to="`/literature/${articleId}/chapters/${chapter.id}`"
          :data-testid="`literature-toc-${chapter.id}`"
          :aria-current="chapter.id === currentChapterId ? 'page' : undefined"
          :title="chapter.title"
          class="toc-link grid min-h-11 min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-sm"
          :class="showWordCount ? '@sm:grid-cols-[2rem_minmax(0,1fr)_auto]' : undefined"
          @click="emit('select', chapter.id)"
        >
          <span class="w-8 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" :class="showWordCount ? 'row-span-2 @sm:row-span-1' : undefined">{{ index + 1 }}</span>
          <span class="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{{ chapter.title }}</span>
          <span v-if="showWordCount" class="col-start-2 text-xs text-[var(--md-sys-color-on-surface-variant)] @sm:col-start-3">{{ t('literature.detail.chapterWords', { count: numberFormat.format(chapter.wordCount) }) }}</span>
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
