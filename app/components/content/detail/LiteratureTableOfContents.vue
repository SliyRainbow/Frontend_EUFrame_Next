<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { LiteratureDetailChapter } from '../../../features/content/model/literature-detail'

/**
 * 小说目录：作品页与阅读页目录栏共用。只列已发布的章节，序号始终保持目录原始章序。
 * 按容器宽度分列（作品页两列、抽屉里一列），支持正序与倒序浏览。
 */
const props = withDefaults(defineProps<{
  articleId: string
  chapters: LiteratureDetailChapter[]
  /** 正在读的章节：高亮并标 aria-current */
  currentChapterId?: string
  /** 阅读页目录只保留章节导航，作品页仍可展示字数。 */
  showWordCount?: boolean
  /** 倒序排列时仍保留每章真实的第几章序号。 */
  reversed?: boolean
}>(), { currentChapterId: '', showWordCount: true, reversed: false })
const emit = defineEmits<{ select: [chapterId: string] }>()

const { t, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

const displayItems = computed(() => {
  const indexed = props.chapters.map((chapter, index) => ({
    chapter,
    numberLabel: String(index + 1).padStart(2, '0')
  }))
  return props.reversed ? [...indexed].reverse() : indexed
})
</script>

<template>
  <div class="@container min-w-0">
    <ol data-testid="literature-toc" class="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 @lg:grid-cols-2">
      <li v-for="item in displayItems" :key="item.chapter.id" class="min-w-0">
        <NuxtLink
          :to="`/literature/${articleId}/chapters/${item.chapter.id}`"
          :data-testid="`literature-toc-${item.chapter.id}`"
          :aria-current="item.chapter.id === currentChapterId ? 'page' : undefined"
          :title="item.chapter.title"
          class="toc-link relative grid min-h-11 min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 rounded-xl px-3 py-2.5 text-sm transition-colors"
          :class="showWordCount ? '@sm:grid-cols-[2.25rem_minmax(0,1fr)_auto]' : undefined"
          @click="emit('select', item.chapter.id)"
        >
          <span
            class="toc-link__index text-xs font-medium tabular-nums"
            :class="showWordCount ? 'row-span-2 @sm:row-span-1' : undefined"
          >
            {{ item.numberLabel }}
          </span>
          <span class="line-clamp-2 min-w-0 leading-snug [overflow-wrap:anywhere]">{{ item.chapter.title }}</span>
          <span
            v-if="showWordCount"
            class="col-start-2 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)] @sm:col-start-3"
          >
            {{ t('literature.detail.chapterWords', { count: numberFormat.format(item.chapter.wordCount) }) }}
          </span>
        </NuxtLink>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.toc-link {
  color: var(--md-sys-color-on-surface);
}
.toc-link__index {
  color: var(--md-sys-color-on-surface-variant);
}
.toc-link:hover {
  background: var(--md-sys-color-surface-container-high);
}
.toc-link[aria-current='page'] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
.toc-link[aria-current='page'] .toc-link__index {
  color: var(--md-sys-color-primary);
  font-weight: 700;
}
</style>
