<script setup lang="ts">
/**
 * 审核台多章文学审阅工作区：
 * 采用「顶部审阅控制栏 + 可折叠多列章节目录面板 + 全宽阅读画布」上下结构，避免在左右双栏审核台中再嵌侧栏挤压阅读宽度。
 * 支持：
 * 1. 修订稿自动聚焦首个变更章节，并可筛选「仅看变更章节」；
 * 2. 单章审阅与多章连续流式审阅（通过批量接口一次拉取多章，消除 N+1 请求）；
 * 3. 修改过正文的章节支持一键展开与线上版本的段落级差异对照；
 * 4. 支持按章标记问题，驳回时自动将问题章节标题带入原因输入框。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import LoadErrorState from '../../../ui/LoadErrorState.vue'
import RichTextContent from '../../../common/RichTextContent.vue'
import { fetchReviewChapter, fetchReviewChapters } from '../../../../features/content/api/content-review'
import type { LiteratureChapterEntry } from '../../../../features/content/model/content-article'
import { diffChapterBodies, type ChapterDiffSegment } from '../../../../features/content/presentation/content-literature-diff'
import { resolveErrorMessage } from '../../../../utils/error-message'

type ChapterMark = 'added' | 'rewritten' | 'renamed'
type ReadingMode = 'single' | 'stream'

interface IndexedChapter {
  chapter: LiteratureChapterEntry
  index: number
  mark: ChapterMark | null
}

const STREAM_BATCH_SIZE = 5

const props = withDefaults(defineProps<{
  articleId: string
  chapters: LiteratureChapterEntry[]
  /** 线上章节目录：预览待审修订稿时传入，用于识别新增、改文、改名章节及拉取线上正文做段落对比 */
  baseline?: LiteratureChapterEntry[] | null
  fetchChapter?: typeof fetchReviewChapter
  fetchBatch?: typeof fetchReviewChapters
}>(), {
  baseline: null,
  fetchChapter: undefined,
  fetchBatch: undefined
})

const emit = defineEmits<{
  flagChapters: [labels: string[]]
}>()

const PREVIEW = 'admin.content.review.preview.literature'
const { t, locale } = useI18n()
const config = useRuntimeConfig()

const mode = ref<ReadingMode>('single')
const onlyChanged = ref(false)
const tocOpen = ref(true)
const activeIndex = ref(0)
const streamLimit = ref(STREAM_BATCH_SIZE)

/** 作品当前版本章节正文缓存（key: chapterId） */
const bodies = ref<Record<string, string>>({})
/** 修订稿对照模式下从线上拉取的原版章节正文缓存（key: chapterId） */
const baselineBodies = ref<Record<string, string>>({})
const diffOpenIndices = ref<Set<number>>(new Set())
const expandedDiffBlocks = ref<Set<string>>(new Set())
const flaggedIndices = ref<Set<number>>(new Set())

const loadingId = ref('')
const streamLoading = ref(false)
const diffLoadingId = ref('')
const loadError = ref<{ id: string; message: string } | null>(null)
const streamError = ref<string | null>(null)

const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const baselineTitles = computed(() => new Map((props.baseline ?? []).map(chapter => [chapter.id, chapter.title])))

const indexedChapters = computed<IndexedChapter[]>(() => props.chapters.map((chapter, index) => ({
  chapter,
  index,
  mark: resolveMark(chapter)
})))

const changedChapters = computed(() => indexedChapters.value.filter(item => item.mark !== null))
const totalWords = computed(() => props.chapters.reduce((sum, item) => sum + (item.wordCount || 0), 0))

const filteredChapters = computed<IndexedChapter[]>(() => {
  if (onlyChanged.value && changedChapters.value.length > 0) {
    return changedChapters.value
  }
  return indexedChapters.value
})

const streamChapters = computed(() => filteredChapters.value.slice(0, streamLimit.value))
const remainingStreamCount = computed(() => Math.max(0, filteredChapters.value.length - streamChapters.value.length))

const active = computed(() => props.chapters[activeIndex.value] ?? null)
const activeMark = computed(() => active.value ? resolveMark(active.value) : null)
const activeBody = computed(() => resolveChapterBody(active.value))

const currentFilteredPos = computed(() => filteredChapters.value.findIndex(item => item.index === activeIndex.value))
const prevFilteredIndex = computed(() => currentFilteredPos.value > 0 ? filteredChapters.value[currentFilteredPos.value - 1]!.index : null)
const nextFilteredIndex = computed(() => (
  currentFilteredPos.value >= 0 && currentFilteredPos.value < filteredChapters.value.length - 1
    ? filteredChapters.value[currentFilteredPos.value + 1]!.index
    : null
))

watch(() => [props.articleId, props.chapters] as const, ([nextArticleId], prev) => {
  const articleSwitched = !prev || prev[0] !== nextArticleId
  if (articleSwitched) {
    onlyChanged.value = false
    mode.value = 'single'
    streamLimit.value = STREAM_BATCH_SIZE
    diffOpenIndices.value = new Set()
    expandedDiffBlocks.value = new Set()
    flaggedIndices.value = new Set()
    emit('flagChapters', [])
    const firstChanged = changedChapters.value[0]?.index
    activeIndex.value = firstChanged !== undefined
      ? firstChanged
      : 0
  } else {
    activeIndex.value = Math.min(activeIndex.value, Math.max(0, props.chapters.length - 1))
  }
  tocOpen.value = props.chapters.length > 1
  void syncLoad()
}, { immediate: true })

function chapterKey(chapter: LiteratureChapterEntry, index: number): string {
  return chapter.id || `new-${index}`
}

function resolveMark(chapter: LiteratureChapterEntry): ChapterMark | null {
  if (!props.baseline) return null
  if (!chapter.id || !baselineTitles.value.has(chapter.id)) return 'added'
  if (chapter.bodyHtml !== undefined) return 'rewritten'
  return baselineTitles.value.get(chapter.id) === chapter.title ? null : 'renamed'
}

/** 保持模板兼容名称 */
function mark(chapter: LiteratureChapterEntry): ChapterMark | null {
  return resolveMark(chapter)
}

function resolveChapterBody(chapter: LiteratureChapterEntry | null): string | null {
  if (!chapter) return null
  if (chapter.bodyHtml !== undefined) return chapter.bodyHtml
  return chapter.id ? bodies.value[chapter.id] ?? null : null
}

function select(index: number) {
  if (index < 0 || index >= props.chapters.length) return
  activeIndex.value = index
  if (mode.value === 'single') {
    void loadActive()
  }
}

function setMode(next: ReadingMode) {
  if (mode.value === next) return
  mode.value = next
  streamLimit.value = STREAM_BATCH_SIZE
  void syncLoad()
}

function toggleOnlyChanged() {
  onlyChanged.value = !onlyChanged.value
  streamLimit.value = STREAM_BATCH_SIZE
  if (onlyChanged.value && changedChapters.value.length > 0) {
    const stillVisible = changedChapters.value.some(item => item.index === activeIndex.value)
    if (!stillVisible) {
      activeIndex.value = changedChapters.value[0]!.index
    }
  }
  void syncLoad()
}

function loadMoreStream() {
  streamLimit.value += STREAM_BATCH_SIZE
  void loadStreamBatch()
}

async function syncLoad() {
  if (mode.value === 'stream') {
    await loadStreamBatch()
  } else {
    await loadActive()
  }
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
    if (active.value?.id === id) {
      loadError.value = { id, message: resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`) }
    }
  } finally {
    if (loadingId.value === id) loadingId.value = ''
  }
}

async function loadStreamBatch() {
  const missingIds = streamChapters.value
    .map(item => item.chapter)
    .filter(chapter => chapter.bodyHtml === undefined && Boolean(chapter.id) && bodies.value[chapter.id] === undefined)
    .map(chapter => chapter.id)
  if (!missingIds.length) return

  streamLoading.value = true
  streamError.value = null
  try {
    const apiBase = config.public.apiBase as string | undefined
    if (props.fetchBatch || !props.fetchChapter) {
      const loadedList = await (props.fetchBatch ?? fetchReviewChapters)(props.articleId, missingIds, { apiBase })
      const nextBodies = { ...bodies.value }
      for (const item of loadedList) {
        nextBodies[item.id] = item.bodyHtml
      }
      bodies.value = nextBodies
    } else {
      const loadedList = await Promise.all(missingIds.map(id => props.fetchChapter!(props.articleId, id, { apiBase })))
      const nextBodies = { ...bodies.value }
      for (const item of loadedList) {
        nextBodies[item.id] = item.bodyHtml
      }
      bodies.value = nextBodies
    }
  } catch (error) {
    streamError.value = resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`)
  } finally {
    streamLoading.value = false
  }
}

function canDiffChapter(item: IndexedChapter): boolean {
  return item.mark === 'rewritten' && Boolean(item.chapter.id) && item.chapter.bodyHtml !== undefined
}

function isDiffOpen(index: number): boolean {
  return diffOpenIndices.value.has(index)
}

async function toggleDiff(item: IndexedChapter) {
  const next = new Set(diffOpenIndices.value)
  if (next.has(item.index)) {
    next.delete(item.index)
    diffOpenIndices.value = next
    return
  }
  next.add(item.index)
  diffOpenIndices.value = next

  const id = item.chapter.id
  if (!id || baselineBodies.value[id] !== undefined) return
  diffLoadingId.value = id
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(props.articleId, id, {
      apiBase: config.public.apiBase as string | undefined
    })
    baselineBodies.value = { ...baselineBodies.value, [id]: loaded.bodyHtml }
  } catch (error) {
    loadError.value = { id, message: resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`) }
  } finally {
    if (diffLoadingId.value === id) diffLoadingId.value = ''
  }
}

function diffSegmentsFor(chapter: LiteratureChapterEntry): ChapterDiffSegment[] {
  const onlineHtml = baselineBodies.value[chapter.id] ?? ''
  return diffChapterBodies(onlineHtml, chapter.bodyHtml ?? '')
}

function toggleCollapsedDiff(blockKey: string) {
  const next = new Set(expandedDiffBlocks.value)
  if (next.has(blockKey)) next.delete(blockKey)
  else next.add(blockKey)
  expandedDiffBlocks.value = next
}

function isFlagged(index: number): boolean {
  return flaggedIndices.value.has(index)
}

function toggleFlag(index: number) {
  const next = new Set(flaggedIndices.value)
  if (next.has(index)) next.delete(index)
  else next.add(index)
  flaggedIndices.value = next

  const labels = [...next]
    .sort((a, b) => a - b)
    .map((chapterIdx) => {
      const target = props.chapters[chapterIdx]
      const numberLabel = t(`${PREVIEW}.chapterNumber`, { number: chapterIdx + 1 })
      return target?.title ? `${numberLabel}《${target.title}》` : numberLabel
    })
  emit('flagChapters', labels)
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
      <!-- 顶部章节审阅控制栏 -->
      <header class="review-novel__toolbar">
        <div class="review-novel__summary">
          <span class="review-novel__badge"><UIcon name="i-lucide-book-open-text" class="size-4" /></span>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ t(`${PREVIEW}.overview`, { chapters: chapters.length, words: numberFormat.format(totalWords) }) }}</strong>
              <span v-if="changedChapters.length" class="review-chip review-chip--strong">
                {{ t(`${PREVIEW}.changedCount`, { count: changedChapters.length }) }}
              </span>
              <span v-if="flaggedIndices.size" class="review-chip review-chip--error" data-testid="review-literature-flagged-count">
                {{ t(`${PREVIEW}.flaggedCount`, { count: flaggedIndices.size }) }}
              </span>
            </div>
          </div>
        </div>

        <md-chip-set class="review-novel__controls">
          <md-filter-chip
            data-testid="review-literature-mode-single"
            :label="t(`${PREVIEW}.modes.single`)"
            :selected="mode === 'single' || undefined"
            @click.prevent="setMode('single')"
          />
          <md-filter-chip
            v-if="chapters.length > 1"
            data-testid="review-literature-mode-stream"
            :label="t(`${PREVIEW}.modes.stream`)"
            :selected="mode === 'stream' || undefined"
            @click.prevent="setMode('stream')"
          />
          <md-filter-chip
            v-if="changedChapters.length > 0"
            data-testid="review-literature-filter-changed"
            :label="t(`${PREVIEW}.onlyChanged`, { count: changedChapters.length })"
            :selected="onlyChanged || undefined"
            @click.prevent="toggleOnlyChanged"
          />
          <md-filter-chip
            v-if="mode === 'single' && chapters.length > 1"
            data-testid="review-literature-toc-toggle"
            :label="tocOpen ? t(`${PREVIEW}.hideToc`) : t(`${PREVIEW}.showToc`, { count: filteredChapters.length })"
            :selected="tocOpen || undefined"
            @click.prevent="tocOpen = !tocOpen"
          />
        </md-chip-set>
      </header>

      <!-- 单章审阅：紧凑多列目录面板 + 全宽阅读器 -->
      <template v-if="mode === 'single'">
        <md-list v-show="tocOpen" class="review-novel__toc" :aria-label="t(`${PREVIEW}.toc`)">
          <md-list-item
            v-for="item in filteredChapters"
            :key="chapterKey(item.chapter, item.index)"
            type="button"
            :data-testid="`review-chapter-${item.index}`"
            :data-active="item.index === activeIndex || undefined"
            :class="[
              'review-novel__toc-item',
              {
                'review-novel__chapter--active': item.index === activeIndex,
                'review-novel__chapter--flagged': isFlagged(item.index)
              }
            ]"
            @click="select(item.index)"
          >
            <span slot="start" class="review-novel__number">{{ item.index + 1 }}</span>
            <span slot="headline">{{ item.chapter.title }}</span>
            <span slot="end" class="review-novel__item-badges">
              <span v-if="isFlagged(item.index)" class="review-novel__flag-dot" :title="t(`${PREVIEW}.flagged`)" />
              <span v-if="mark(item.chapter)" class="review-chip" :data-testid="`review-chapter-mark-${item.index}`">
                {{ t(`${PREVIEW}.marks.${mark(item.chapter)}`) }}
              </span>
            </span>
          </md-list-item>
        </md-list>

        <article v-if="active" class="review-novel__reader" :aria-busy="loadingId === active.id">
          <header class="review-novel__chapter-header">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t(`${PREVIEW}.chapterNumber`, { number: activeIndex + 1 }) }} · {{ t(`${PREVIEW}.words`, { count: numberFormat.format(active.wordCount) }) }}</span>
                <span v-if="activeMark" class="review-chip review-chip--strong">{{ t(`${PREVIEW}.marks.${activeMark}`) }}</span>
              </div>
              <h3>{{ active.title }}</h3>
            </div>

            <md-chip-set class="review-novel__chapter-actions">
              <md-filter-chip
                v-if="canDiffChapter({ chapter: active, index: activeIndex, mark: activeMark })"
                data-testid="review-chapter-diff-toggle"
                :label="t(`${PREVIEW}.diff.toggle`)"
                :selected="isDiffOpen(activeIndex) || undefined"
                @click.prevent="toggleDiff({ chapter: active, index: activeIndex, mark: activeMark })"
              />
              <md-filter-chip
                :data-testid="`review-chapter-flag-${activeIndex}`"
                :label="isFlagged(activeIndex) ? t(`${PREVIEW}.flagged`) : t(`${PREVIEW}.flagIssue`)"
                :selected="isFlagged(activeIndex) || undefined"
                @click.prevent="toggleFlag(activeIndex)"
              />
            </md-chip-set>
          </header>

          <p v-if="(loadingId && loadingId === active.id) || (isDiffOpen(activeIndex) && diffLoadingId === active.id)" class="review-novel__state">
            {{ t(`${PREVIEW}.loading`) }}
          </p>
          <LoadErrorState
            v-else-if="loadError && loadError.id === active.id"
            compact
            :message="loadError.message"
            retry-test-id="review-chapter-retry"
            @retry="loadActive"
          />

          <div v-else-if="isDiffOpen(activeIndex) && baselineBodies[active.id] !== undefined" class="review-diff" data-testid="review-chapter-diff">
            <template v-for="(segment, segIdx) in diffSegmentsFor(active)" :key="`diff-${activeIndex}-${segIdx}`">
              <div v-if="segment.kind === 'collapsed'" class="review-diff__collapsed">
                <template v-if="expandedDiffBlocks.has(`${activeIndex}-${segIdx}`)">
                  <p v-for="(line, lineIdx) in segment.lines" :key="lineIdx" class="review-diff__line">{{ line }}</p>
                </template>
                <md-text-button v-else @click="toggleCollapsedDiff(`${activeIndex}-${segIdx}`)">
                  {{ t(`${PREVIEW}.diff.expandUnchanged`, { count: segment.lines.length }) }}
                </md-text-button>
              </div>
              <div v-else :class="['review-diff__block', `review-diff__block--${segment.kind}`]">
                <span v-if="segment.kind !== 'unchanged'" class="review-diff__tag">
                  {{ t(`${PREVIEW}.diff.${segment.kind}`) }}
                </span>
                <p v-for="(line, lineIdx) in segment.lines" :key="lineIdx" class="review-diff__line">{{ line }}</p>
              </div>
            </template>
          </div>

          <RichTextContent v-else :html="activeBody" variant="reading" reveal-hidden-rules data-testid="review-chapter-body">
            <template #empty>{{ t(`${PREVIEW}.emptyBody`) }}</template>
          </RichTextContent>

          <footer v-if="filteredChapters.length > 1" class="review-novel__footer">
            <md-text-button :disabled="prevFilteredIndex === null" @click="prevFilteredIndex !== null && select(prevFilteredIndex)">
              {{ t(`${PREVIEW}.previous`) }}
            </md-text-button>
            <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {{ currentFilteredPos + 1 }} / {{ filteredChapters.length }}
            </span>
            <md-text-button :disabled="nextFilteredIndex === null" @click="nextFilteredIndex !== null && select(nextFilteredIndex)">
              {{ t(`${PREVIEW}.next`) }}
            </md-text-button>
          </footer>
        </article>
      </template>

      <!-- 连续流式审阅：批量请求多章正文，一屏连贯往下审读 -->
      <div v-else class="review-novel__stream" data-testid="review-literature-stream">
        <LoadErrorState
          v-if="streamError"
          compact
          :message="streamError"
          retry-test-id="review-chapter-retry"
          @retry="loadStreamBatch"
        />

        <article
          v-for="item in streamChapters"
          :key="chapterKey(item.chapter, item.index)"
          class="review-novel__stream-chapter"
          :data-testid="`review-stream-chapter-${item.index}`"
        >
          <header class="review-novel__chapter-header">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t(`${PREVIEW}.chapterNumber`, { number: item.index + 1 }) }} · {{ t(`${PREVIEW}.words`, { count: numberFormat.format(item.chapter.wordCount) }) }}</span>
                <span v-if="item.mark" class="review-chip review-chip--strong">{{ t(`${PREVIEW}.marks.${item.mark}`) }}</span>
              </div>
              <h3>{{ item.chapter.title }}</h3>
            </div>

            <md-chip-set class="review-novel__chapter-actions">
              <md-filter-chip
                v-if="canDiffChapter(item)"
                :label="t(`${PREVIEW}.diff.toggle`)"
                :selected="isDiffOpen(item.index) || undefined"
                @click.prevent="toggleDiff(item)"
              />
              <md-filter-chip
                :data-testid="`review-chapter-flag-${item.index}`"
                :label="isFlagged(item.index) ? t(`${PREVIEW}.flagged`) : t(`${PREVIEW}.flagIssue`)"
                :selected="isFlagged(item.index) || undefined"
                @click.prevent="toggleFlag(item.index)"
              />
            </md-chip-set>
          </header>

          <p v-if="streamLoading && resolveChapterBody(item.chapter) === null" class="review-novel__state">
            {{ t(`${PREVIEW}.loading`) }}
          </p>
          <div v-else-if="isDiffOpen(item.index) && baselineBodies[item.chapter.id] !== undefined" class="review-diff">
            <template v-for="(segment, segIdx) in diffSegmentsFor(item.chapter)" :key="`sdiff-${item.index}-${segIdx}`">
              <div v-if="segment.kind === 'collapsed'" class="review-diff__collapsed">
                <template v-if="expandedDiffBlocks.has(`s-${item.index}-${segIdx}`)">
                  <p v-for="(line, lineIdx) in segment.lines" :key="lineIdx" class="review-diff__line">{{ line }}</p>
                </template>
                <md-text-button v-else @click="toggleCollapsedDiff(`s-${item.index}-${segIdx}`)">
                  {{ t(`${PREVIEW}.diff.expandUnchanged`, { count: segment.lines.length }) }}
                </md-text-button>
              </div>
              <div v-else :class="['review-diff__block', `review-diff__block--${segment.kind}`]">
                <span v-if="segment.kind !== 'unchanged'" class="review-diff__tag">
                  {{ t(`${PREVIEW}.diff.${segment.kind}`) }}
                </span>
                <p v-for="(line, lineIdx) in segment.lines" :key="lineIdx" class="review-diff__line">{{ line }}</p>
              </div>
            </template>
          </div>
          <RichTextContent v-else :html="resolveChapterBody(item.chapter)" variant="reading" reveal-hidden-rules>
            <template #empty>{{ t(`${PREVIEW}.emptyBody`) }}</template>
          </RichTextContent>
        </article>

        <div v-if="remainingStreamCount > 0" class="flex justify-center pt-2">
          <md-outlined-button
            data-testid="review-literature-stream-more"
            :disabled="streamLoading"
            @click="loadMoreStream"
          >
            <UIcon slot="icon" name="i-lucide-chevrons-down" class="size-4" />
            {{ t(`${PREVIEW}.loadMoreChapters`, { count: Math.min(STREAM_BATCH_SIZE, remainingStreamCount), remaining: remainingStreamCount }) }}
          </md-outlined-button>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.review-novel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}

.review-novel__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 12px 14px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 65%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.review-novel__summary {
  display: flex;
  align-items: center;
  gap: 10px;
}

.review-novel__badge {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.review-novel__summary strong {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.review-novel__controls,
.review-novel__chapter-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-filter-chip-container-height: 30px;
  --md-filter-chip-container-shape: 9999px;
  --md-filter-chip-label-text-size: 12px;
}

.review-novel__toc {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px;
  max-height: 212px;
  overflow-y: auto;
  padding: 8px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.review-novel__toc md-list-item {
  --md-list-item-one-line-container-height: 40px;
  --md-list-item-leading-space: 10px;
  --md-list-item-trailing-space: 10px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-lowest);
}

.review-novel__chapter--active {
  background: var(--md-sys-color-secondary-container) !important;
}

.review-novel__chapter--flagged {
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-error) 55%, transparent);
}

.review-novel__number {
  min-width: 20px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.review-novel__item-badges {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.review-novel__flag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--md-sys-color-error);
}

.review-novel__reader {
  min-width: 0;
}

.review-novel__chapter-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
}

.review-novel__chapter-header h3 {
  margin: 4px 0 0;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.4;
}

.review-novel__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 24px;
  padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
}

.review-novel__state {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 13px;
}

.review-novel__stream {
  display: grid;
  gap: 24px;
}

.review-novel__stream-chapter {
  min-width: 0;
  padding: 20px 22px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.review-diff {
  display: grid;
  gap: 8px;
}

.review-diff__block {
  display: grid;
  gap: 6px;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.75;
}

.review-diff__block--unchanged {
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-low);
}

.review-diff__block--removed {
  border-left: 3px solid var(--md-sys-color-error);
  color: var(--md-sys-color-on-error-container);
  background: color-mix(in srgb, var(--md-sys-color-error-container) 60%, transparent);
}

.review-diff__block--added {
  border-left: 3px solid var(--md-sys-color-primary);
  color: var(--md-sys-color-on-surface);
  background: color-mix(in srgb, var(--md-sys-color-primary-container) 55%, transparent);
}

.review-diff__tag {
  justify-self: start;
  border-radius: 9999px;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 700;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 75%, transparent);
}

.review-diff__line {
  margin: 0;
  overflow-wrap: anywhere;
}

.review-diff__collapsed {
  display: grid;
  justify-items: center;
  padding: 4px 8px;
  border-radius: 10px;
  border: 1px dashed var(--md-sys-color-outline-variant);
}

@media (max-width: 640px) {
  .review-novel__toc {
    grid-template-columns: 1fr;
  }
  .review-novel__stream-chapter {
    padding: 16px;
  }
}
</style>
