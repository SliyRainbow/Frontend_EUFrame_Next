<script setup lang="ts">
/**
 * 审核台读小说：左边目录，右边读当前这一章。正文按章加载——修订稿里改过（或新加）的章节带着那一版正文，
 * 其余章节从作品当前的这一版里取。预览修订稿时对照线上目录，标出新章节、改过正文、改过标题的章节。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ArticleRichText from '../../../content/detail/ArticleRichText.vue'
import { fetchReviewChapter } from '../../../../features/content/api/content-review'
import type { LiteratureChapterEntry } from '../../../../features/content/model/content-article'
import { resolveErrorMessage } from '../../../../utils/error-message'

type ChapterMark = 'added' | 'rewritten' | 'renamed'

const props = withDefaults(defineProps<{
  articleId: string
  chapters: LiteratureChapterEntry[]
  /** 线上的目录：预览修订稿时传入，用来标出改动 */
  baseline?: LiteratureChapterEntry[] | null
  fetchChapter?: typeof fetchReviewChapter
}>(), {
  baseline: null,
  fetchChapter: undefined
})

const PREVIEW = 'admin.content.review.preview.literature'
const { t, locale } = useI18n()
const config = useRuntimeConfig()
const activeIndex = ref(0)
/** 按章节 id 缓存取回的正文：来回切换不重复请求 */
const bodies = ref<Record<string, string>>({})
const loadingId = ref('')
const loadError = ref<{ id: string, message: string } | null>(null)
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

const active = computed(() => props.chapters[activeIndex.value] ?? null)
const baselineTitles = computed(() => new Map((props.baseline ?? []).map(chapter => [chapter.id, chapter.title])))
const activeBody = computed(() => {
  const chapter = active.value
  if (!chapter) return null
  if (chapter.bodyHtml !== undefined) return chapter.bodyHtml
  return chapter.id ? bodies.value[chapter.id] ?? null : null
})

// 章节 id 全站唯一，缓存不必随作品清空；作品版本变了（修订稿通过）由上层换一个组件实例
watch(() => props.chapters, () => {
  activeIndex.value = Math.min(activeIndex.value, Math.max(0, props.chapters.length - 1))
  void loadActive()
}, { immediate: true })

function chapterKey(chapter: LiteratureChapterEntry, index: number): string {
  return chapter.id || `new-${index}`
}

function mark(chapter: LiteratureChapterEntry): ChapterMark | null {
  if (!props.baseline) return null
  if (!chapter.id || !baselineTitles.value.has(chapter.id)) return 'added'
  if (chapter.bodyHtml !== undefined) return 'rewritten'
  return baselineTitles.value.get(chapter.id) === chapter.title ? null : 'renamed'
}

function select(index: number) {
  activeIndex.value = index
  void loadActive()
}

async function loadActive() {
  const chapter = active.value
  if (!chapter || chapter.bodyHtml !== undefined || !chapter.id || bodies.value[chapter.id] !== undefined) return
  const id = chapter.id
  loadingId.value = id
  loadError.value = null
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(props.articleId, id, {
      apiBase: config.public.apiBase as string | undefined
    })
    bodies.value = { ...bodies.value, [id]: loaded.bodyHtml }
  } catch (error) {
    if (active.value?.id === id) loadError.value = { id, message: resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`) }
  } finally {
    if (loadingId.value === id) loadingId.value = ''
  }
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="review-literature-preview" class="review-novel">
    <div v-if="!chapters.length" class="review-unavailable">
      <UIcon name="i-lucide-book-x" /><span>{{ t(`${PREVIEW}.empty`) }}</span>
    </div>
    <template v-else>
      <md-list class="review-novel__toc" :aria-label="t(`${PREVIEW}.toc`)">
        <md-list-item
          v-for="(chapter, index) in chapters" :key="chapterKey(chapter, index)" type="button"
          :data-testid="`review-chapter-${index}`" :data-active="index === activeIndex || undefined"
          :class="{ 'review-novel__chapter--active': index === activeIndex }" @click="select(index)"
        >
          <span slot="start" class="review-novel__number">{{ index + 1 }}</span>
          <span slot="headline">{{ chapter.title }}</span>
          <span v-if="mark(chapter)" slot="end" class="review-chip" :data-testid="`review-chapter-mark-${index}`">{{ t(`${PREVIEW}.marks.${mark(chapter)}`) }}</span>
        </md-list-item>
      </md-list>

      <article v-if="active" class="review-novel__reader" :aria-busy="loadingId === active.id">
        <header>
          <p>{{ t(`${PREVIEW}.chapterNumber`, { number: activeIndex + 1 }) }} · {{ t(`${PREVIEW}.words`, { count: numberFormat.format(active.wordCount) }) }}</p>
          <h3>{{ active.title }}</h3>
        </header>
        <p v-if="loadingId && loadingId === active.id" class="review-novel__state">{{ t(`${PREVIEW}.loading`) }}</p>
        <div v-else-if="loadError && loadError.id === active.id" class="review-novel__state">
          <span>{{ loadError.message }}</span>
          <md-text-button data-testid="review-chapter-retry" @click="loadActive">{{ t(`${PREVIEW}.retry`) }}</md-text-button>
        </div>
        <ArticleRichText v-else :html="activeBody" variant="reading" data-testid="review-chapter-body">
          <template #empty>{{ t(`${PREVIEW}.emptyBody`) }}</template>
        </ArticleRichText>
        <footer>
          <md-text-button :disabled="activeIndex === 0" @click="select(activeIndex - 1)">{{ t(`${PREVIEW}.previous`) }}</md-text-button>
          <md-text-button :disabled="activeIndex >= chapters.length - 1" @click="select(activeIndex + 1)">{{ t(`${PREVIEW}.next`) }}</md-text-button>
        </footer>
      </article>
    </template>
  </section>
</template>

<style scoped>
.review-novel { display:grid; grid-template-columns:minmax(180px,240px) minmax(0,1fr); gap:20px; align-items:start; }
.review-novel > .review-unavailable { grid-column:1/-1; }
.review-novel__toc { position:sticky; top:0; max-height:70vh; overflow:auto; padding:0; background:transparent; }
.review-novel__toc md-list-item { --md-list-item-one-line-container-height:44px; border-radius:var(--md-sys-shape-medium,12px); }
.review-novel__chapter--active { background:var(--md-sys-color-secondary-container); }
.review-novel__number { min-width:22px; color:var(--md-sys-color-on-surface-variant); font-size:12px; font-variant-numeric:tabular-nums; }
.review-novel__reader { min-width:0; }
.review-novel__reader header p { color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.review-novel__reader header h3 { margin:4px 0 18px; font-size:20px; font-weight:700; }
.review-novel__reader footer { display:flex; justify-content:space-between; margin-top:24px; }
.review-novel__state { display:flex; align-items:center; gap:8px; color:var(--md-sys-color-on-surface-variant); font-size:13px; }
@media (max-width:760px) { .review-novel { grid-template-columns:1fr; } .review-novel__toc { position:static; max-height:240px; } }
</style>
