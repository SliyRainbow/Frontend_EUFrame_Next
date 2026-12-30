<script setup lang="ts">
/**
 * 审核台多章文学沉浸式审阅工作台（MDUI 2 前台阅读级排版 + 审核雷达增强）：
 * 1. 顶部悬浮阅读控制栏：目录抽屉触发器（支持搜索与正倒序）、已阅进度胶囊、[单章 | 流式] 同心圆胶囊切换与 Aa 阅读排版面板；
 * 2. 修订稿智能聚焦：自动定位首个变更章节，提供变更统计条、一键「仅看变更章节」筛选、「下一变更章」快跳与线上段落级差异对照；
 * 3. 作品导读融合：存在非空导读（`introHtml`）时内聚于阅读台首部并支持一键收起，彻底告别流式多章底部孤立正文卡片；
 * 4. 审核雷达与标记：自动嗅探章节内的插图、外部链接、权限隐藏块与异常短章，支持按章「标记待改」并在驳回时自动带入原因框。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import LoadErrorState from '../../../ui/LoadErrorState.vue'
import RichTextContent from '../../../shared/RichTextContent.vue'
import { useLiteratureReaderPreferences } from '../../../../composables/content/useLiteratureReaderPreferences'
import { useReducedMotion } from '../../../../composables/ui/useReducedMotion'
import { useRequestScope } from '../../../../composables/ui/useRequestScope'
import { fetchReviewChapter, fetchReviewChapters } from '../../../../features/content/api/review'
import type { LiteratureChapterEntry } from '../../../../features/content/model/article'
import {
  DEFAULT_READER_PREFERENCES,
  READER_FONT_FAMILIES,
  READER_FONT_SIZES,
  READER_LINE_SPACINGS
} from '../../../../features/content/model/literatureReaderPreferences'
import { diffChapterBodies, type ChapterDiffSegment } from '../../../../features/content/presentation/literatureDiff'
import { resolveErrorMessage } from '../../../../utils/errorMessage'
import { UI_TRANSITION_MS } from '../../../../utils/uiMotion'

type ChapterMark = 'added' | 'rewritten' | 'renamed'
type ReadingMode = 'single' | 'stream'
type RadarSignal = 'image' | 'link' | 'hidden' | 'short'

interface IndexedChapter {
  chapter: LiteratureChapterEntry
  index: number
  mark: ChapterMark | null
}

const STREAM_BATCH_SIZE = 5
const SHORT_CHAPTER_WORD_THRESHOLD = 50

const props = withDefaults(defineProps<{
  articleId: string
  chapters: LiteratureChapterEntry[]
  /** 线上章节目录：预览待审修订稿时传入，用于识别新增、改文、改名章节及拉取线上正文做段落对比 */
  baseline?: LiteratureChapterEntry[] | null
  /** 作品导读/前言富文本（非空时内聚在小说审阅台顶部展示） */
  introHtml?: string | null
  fetchChapter?: typeof fetchReviewChapter
  fetchBatch?: typeof fetchReviewChapters
}>(), {
  baseline: null,
  introHtml: null,
  fetchChapter: undefined,
  fetchBatch: undefined
})

const emit = defineEmits<{
  flagChapters: [labels: string[]]
}>()

const PREVIEW = 'admin.content.review.preview.literature'
const { t, locale } = useI18n()
const config = useRuntimeConfig()
const reducedMotion = useReducedMotion()
const {
  preferences: readerPrefs,
  typographyVars,
  updatePreferences
} = useLiteratureReaderPreferences()

/** 后台审核舞台默认全宽铺满左栏以提高信息密度，仅应用字体、字号与行距偏好，不叠加窄版心约束。 */
const reviewTypographyVars = computed(() => ({
  '--reader-font-family': typographyVars.value['--reader-font-family'],
  '--reader-font-size': typographyVars.value['--reader-font-size'],
  '--reader-line-height': typographyVars.value['--reader-line-height']
}))

const isDefaultReviewTypography = computed(() =>
  readerPrefs.value.fontFamily === DEFAULT_READER_PREFERENCES.fontFamily
  && readerPrefs.value.fontSize === DEFAULT_READER_PREFERENCES.fontSize
  && readerPrefs.value.lineSpacing === DEFAULT_READER_PREFERENCES.lineSpacing
)

function resetReviewTypography() {
  updatePreferences({
    fontFamily: DEFAULT_READER_PREFERENCES.fontFamily,
    fontSize: DEFAULT_READER_PREFERENCES.fontSize,
    lineSpacing: DEFAULT_READER_PREFERENCES.lineSpacing
  })
}

const fontFamilyIndex = computed(() => Math.max(0, READER_FONT_FAMILIES.indexOf(readerPrefs.value.fontFamily)))
const fontSizeIndex = computed(() => Math.max(0, READER_FONT_SIZES.indexOf(readerPrefs.value.fontSize)))
const lineSpacingIndex = computed(() => Math.max(0, READER_LINE_SPACINGS.indexOf(readerPrefs.value.lineSpacing)))

const rootRef = ref<HTMLElement | null>(null)
const barHostRef = ref<HTMLElement | null>(null)
const tocTriggerWrapRef = ref<HTMLElement | null>(null)
const tocPopoverRef = ref<HTMLElement | null>(null)
const typoTriggerWrapRef = ref<HTMLElement | null>(null)
const typoPopoverRef = ref<HTMLElement | null>(null)
const mode = ref<ReadingMode>('single')
const onlyChanged = ref(false)
const tocOpen = ref(false)
const tocQuery = ref('')
const tocDescending = ref(false)
const typographyOpen = ref(false)
const forewordOpen = ref(true)
const activeIndex = ref(0)
const streamLimit = ref(STREAM_BATCH_SIZE)

/** 作品当前版本章节正文缓存（key: chapterId） */
const bodies = ref<Record<string, string>>({})
/** 修订稿对照模式下从线上拉取的原版章节正文缓存（key: chapterId） */
const baselineBodies = ref<Record<string, string>>({})
const diffOpenIndices = ref<Set<number>>(new Set())
const expandedDiffBlocks = ref<Set<string>>(new Set())
const flaggedIndices = ref<Set<number>>(new Set())
const readIndices = ref<Set<number>>(new Set())

const loadingId = ref('')
const streamLoading = ref(false)
const diffLoadingId = ref('')
const loadError = ref<{ id: string; message: string } | null>(null)
const streamError = ref<string | null>(null)
const reads = useRequestScope(() => props.articleId)
const diffReads = useRequestScope(() => props.articleId)

const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const baselineTitles = computed(() => new Map((props.baseline ?? []).map(chapter => [chapter.id, chapter.title])))
const hasForeword = computed(() => {
  const raw = (props.introHtml ?? '').replace(/<[^>]*>/g, '').trim()
  return Boolean(raw || /<img\b/i.test(props.introHtml ?? ''))
})

const indexedChapters = computed<IndexedChapter[]>(() => props.chapters.map((chapter, index) => ({
  chapter,
  index,
  mark: resolveMark(chapter)
})))

const changedChapters = computed(() => indexedChapters.value.filter(item => item.mark !== null))
const revisionStats = computed(() => {
  let added = 0
  let modified = 0
  let words = 0
  for (const item of changedChapters.value) {
    if (item.mark === 'added') added += 1
    else modified += 1
    words += item.chapter.wordCount || 0
  }
  return { added, modified, words }
})

const filteredChapters = computed<IndexedChapter[]>(() => {
  if (onlyChanged.value && changedChapters.value.length > 0) {
    return changedChapters.value
  }
  return indexedChapters.value
})

const displayedTocChapters = computed<IndexedChapter[]>(() => {
  const keyword = tocQuery.value.trim().toLocaleLowerCase()
  const base = keyword
    ? filteredChapters.value.filter(item =>
        item.chapter.title.toLocaleLowerCase().includes(keyword)
        || String(item.index + 1).includes(keyword))
    : filteredChapters.value
  return tocDescending.value ? [...base].reverse() : base
})

const streamChapters = computed(() => filteredChapters.value.slice(0, streamLimit.value))
const remainingStreamCount = computed(() => Math.max(0, filteredChapters.value.length - streamChapters.value.length))

const active = computed(() => props.chapters[activeIndex.value] ?? null)
const activeMark = computed(() => active.value ? resolveMark(active.value) : null)
const activeBody = computed(() => resolveChapterBody(active.value))
const activeSignals = computed<RadarSignal[]>(() => active.value ? chapterSignals(active.value, activeBody.value) : [])

const currentFilteredPos = computed(() => filteredChapters.value.findIndex(item => item.index === activeIndex.value))
const prevFilteredItem = computed(() => currentFilteredPos.value > 0 ? filteredChapters.value[currentFilteredPos.value - 1]! : null)
const nextFilteredItem = computed(() => (
  currentFilteredPos.value >= 0 && currentFilteredPos.value < filteredChapters.value.length - 1
    ? filteredChapters.value[currentFilteredPos.value + 1]!
    : null
))
const prevFilteredIndex = computed(() => prevFilteredItem.value?.index ?? null)
const nextFilteredIndex = computed(() => nextFilteredItem.value?.index ?? null)

const nextChangedIndex = computed<number | null>(() => {
  if (changedChapters.value.length <= 1) return null
  const afterCurrent = changedChapters.value.find(item => item.index > activeIndex.value)
  return (afterCurrent ?? changedChapters.value[0])?.index ?? null
})

watch(() => [props.articleId, props.chapters] as const, ([nextArticleId], prev) => {
  const articleSwitched = !prev || prev[0] !== nextArticleId
  if (articleSwitched) {
    bodies.value = {}
    baselineBodies.value = {}
    loadingId.value = ''
    streamLoading.value = false
    diffLoadingId.value = ''
    loadError.value = null
    streamError.value = null
    onlyChanged.value = false
    tocOpen.value = false
    tocQuery.value = ''
    tocDescending.value = false
    typographyOpen.value = false
    forewordOpen.value = true
    mode.value = 'single'
    streamLimit.value = STREAM_BATCH_SIZE
    diffOpenIndices.value = new Set()
    expandedDiffBlocks.value = new Set()
    flaggedIndices.value = new Set()
    readIndices.value = new Set()
    emit('flagChapters', [])
    const firstChanged = changedChapters.value[0]?.index
    activeIndex.value = firstChanged !== undefined ? firstChanged : 0
  } else {
    activeIndex.value = Math.min(activeIndex.value, Math.max(0, props.chapters.length - 1))
  }
  void syncLoad()
}, { immediate: true })

watch([activeIndex, activeBody, mode], () => {
  if (mode.value === 'single' && active.value && activeBody.value !== null) {
    markChapterRead(activeIndex.value)
  }
}, { immediate: true })

function markChapterRead(index: number) {
  if (index < 0 || index >= props.chapters.length || readIndices.value.has(index)) return
  const next = new Set(readIndices.value)
  next.add(index)
  readIndices.value = next
}

function chapterKey(chapter: LiteratureChapterEntry, index: number): string {
  return chapter.id || `new-${index}`
}

function resolveMark(chapter: LiteratureChapterEntry): ChapterMark | null {
  if (!props.baseline) return null
  if (!chapter.id || !baselineTitles.value.has(chapter.id)) return 'added'
  if (chapter.bodyHtml !== undefined && chapter.bodyHtml !== null) return 'rewritten'
  return baselineTitles.value.get(chapter.id) === chapter.title ? null : 'renamed'
}

function mark(chapter: LiteratureChapterEntry): ChapterMark | null {
  return resolveMark(chapter)
}

function resolveChapterBody(chapter: LiteratureChapterEntry | null): string | null {
  if (!chapter) return null
  if (chapter.bodyHtml !== undefined && chapter.bodyHtml !== null) return chapter.bodyHtml
  return chapter.id ? bodies.value[chapter.id] ?? null : null
}

function chapterSignals(chapter: LiteratureChapterEntry, html: string | null): RadarSignal[] {
  const signals: RadarSignal[] = []
  if (chapter.wordCount > 0 && chapter.wordCount < SHORT_CHAPTER_WORD_THRESHOLD) {
    signals.push('short')
  }
  if (html) {
    if (/<img\b/i.test(html)) signals.push('image')
    if (/<a\b[^>]*href=["']https?:\/\//i.test(html)) signals.push('link')
    if (/\bdata-hide=/i.test(html)) signals.push('hidden')
  }
  return signals
}

function radarIcon(signal: RadarSignal): string {
  switch (signal) {
    case 'image': return 'i-lucide-image'
    case 'link': return 'i-lucide-external-link'
    case 'hidden': return 'i-lucide-eye-off'
    case 'short': return 'i-lucide-sparkles'
  }
}

function scrollReaderToTop() {
  if (typeof window === 'undefined') return
  const anchor = barHostRef.value ?? rootRef.value
  if (!anchor) return
  const scroller = anchor.closest<HTMLElement>('[data-testid="app-content"]')
  const toolbar = anchor.closest('.review-workbench')?.querySelector<HTMLElement>('.review-toolbar')
  const stickyOffset = toolbar ? toolbar.getBoundingClientRect().height + 8 : 10
  const behavior: ScrollBehavior = reducedMotion.value ? 'auto' : 'smooth'

  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect()
    const anchorRect = anchor.getBoundingClientRect()
    const delta = anchorRect.top - (scrollerRect.top + stickyOffset)
    if (delta < -4 || delta > scrollerRect.height * 0.35) {
      const targetTop = Math.max(0, scroller.scrollTop + delta)
      if (typeof scroller.scrollTo === 'function') {
        scroller.scrollTo({ top: targetTop, behavior })
      } else {
        scroller.scrollTop = targetTop
      }
    }
    return
  }

  const rect = anchor.getBoundingClientRect()
  if (rect.top < stickyOffset - 4 || rect.top > window.innerHeight * 0.35) {
    const targetTop = Math.max(0, window.scrollY + rect.top - stickyOffset)
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: targetTop, behavior })
    }
  }
}

function select(index: number, closeDrawer = false) {
  if (index < 0 || index >= props.chapters.length) return
  const switched = activeIndex.value !== index
  activeIndex.value = index
  if (closeDrawer) tocOpen.value = false
  if (mode.value === 'single') {
    void loadActive()
    if (switched) scrollReaderToTop()
  }
}

function toggleToc() {
  typographyOpen.value = false
  tocOpen.value = !tocOpen.value
}

function toggleTypography() {
  tocOpen.value = false
  typographyOpen.value = !typographyOpen.value
}

function setMode(next: ReadingMode) {
  if (mode.value === next) return
  mode.value = next
  tocOpen.value = false
  typographyOpen.value = false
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

function jumpToNextChanged() {
  if (nextChangedIndex.value === null) return
  select(nextChangedIndex.value, true)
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
  if (!chapter) return
  if (chapter.bodyHtml !== undefined && chapter.bodyHtml !== null) {
    markChapterRead(activeIndex.value)
    return
  }
  if (!chapter.id || bodies.value[chapter.id] !== undefined) {
    if (chapter.id && bodies.value[chapter.id] !== undefined) markChapterRead(activeIndex.value)
    return
  }
  const id = chapter.id
  const expectedIndex = activeIndex.value
  const expectedArticleId = props.articleId
  const request = reads.begin(true)
  loadingId.value = id
  loadError.value = null
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(expectedArticleId, id, {
      apiBase: config.public.apiBase as string | undefined,
      signal: request.signal
    })
    if (!request.current() || props.articleId !== expectedArticleId) return
    bodies.value = { ...bodies.value, [id]: loaded.bodyHtml }
    markChapterRead(expectedIndex)
  } catch (error) {
    if (request.current() && props.articleId === expectedArticleId && active.value?.id === id) {
      loadError.value = { id, message: resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`) }
    }
  } finally {
    if (loadingId.value === id) loadingId.value = ''
    request.finish()
  }
}

async function loadStreamBatch() {
  for (const item of streamChapters.value) {
    if (resolveChapterBody(item.chapter) !== null) markChapterRead(item.index)
  }
  const missingIds = streamChapters.value
    .map(item => item.chapter)
    .filter(chapter => (chapter.bodyHtml === undefined || chapter.bodyHtml === null) && Boolean(chapter.id) && bodies.value[chapter.id] === undefined)
    .map(chapter => chapter.id)
  if (!missingIds.length) return

  const expectedArticleId = props.articleId
  const request = reads.begin(true)
  streamLoading.value = true
  streamError.value = null
  try {
    const apiBase = config.public.apiBase as string | undefined
    const loadedList = (props.fetchBatch || !props.fetchChapter)
      ? await (props.fetchBatch ?? fetchReviewChapters)(expectedArticleId, missingIds, { apiBase, signal: request.signal })
      : await Promise.all(missingIds.map(id => props.fetchChapter!(expectedArticleId, id, { apiBase, signal: request.signal })))
    if (!request.current() || props.articleId !== expectedArticleId) return
    const nextBodies = { ...bodies.value }
    for (const item of loadedList) {
      nextBodies[item.id] = item.bodyHtml
    }
    bodies.value = nextBodies
    for (const item of streamChapters.value) {
      if (resolveChapterBody(item.chapter) !== null) markChapterRead(item.index)
    }
  } catch (error) {
    if (request.current() && props.articleId === expectedArticleId) {
      streamError.value = resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`)
    }
  } finally {
    if (request.current()) streamLoading.value = false
    request.finish()
  }
}

function canDiffChapter(item: IndexedChapter): boolean {
  return item.mark === 'rewritten' && Boolean(item.chapter.id) && item.chapter.bodyHtml !== undefined && item.chapter.bodyHtml !== null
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
  const expectedArticleId = props.articleId
  const request = diffReads.begin(true)
  diffLoadingId.value = id
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(expectedArticleId, id, {
      apiBase: config.public.apiBase as string | undefined,
      signal: request.signal
    })
    if (!request.current() || props.articleId !== expectedArticleId) return
    baselineBodies.value = { ...baselineBodies.value, [id]: loaded.bodyHtml }
  } catch (error) {
    if (request.current() && props.articleId === expectedArticleId) {
      loadError.value = { id, message: resolveErrorMessage(error, t, `${PREVIEW}.loadFailed`) }
    }
  } finally {
    if (diffLoadingId.value === id) diffLoadingId.value = ''
    request.finish()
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

function onTocSearchInput(event: Event) {
  tocQuery.value = (event.target as EventTarget & { value?: string }).value ?? ''
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    || tag.startsWith('MD-OUTLINED-TEXT-FIELD') || tag.startsWith('MD-FILLED-TEXT-FIELD')
}

function onWindowKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape' && (tocOpen.value || typographyOpen.value)) {
    tocOpen.value = false
    typographyOpen.value = false
    return
  }
  if (mode.value !== 'single' || props.chapters.length <= 1 || isEditableElement(event.target)) return
  if (event.key === 'ArrowLeft' && prevFilteredIndex.value !== null) {
    event.preventDefault()
    select(prevFilteredIndex.value)
  } else if (event.key === 'ArrowRight' && nextFilteredIndex.value !== null) {
    event.preventDefault()
    select(nextFilteredIndex.value)
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
})

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target
  if (!(target instanceof Node)) return
  if (tocOpen.value && !tocPopoverRef.value?.contains(target) && !tocTriggerWrapRef.value?.contains(target)) {
    tocOpen.value = false
  }
  if (typographyOpen.value && !typoPopoverRef.value?.contains(target) && !typoTriggerWrapRef.value?.contains(target)) {
    typographyOpen.value = false
  }
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<template>
  <section ref="rootRef" data-testid="review-literature-preview" class="review-novel" :style="reviewTypographyVars">
    <!-- 区块 1（按需）：独立作品导读卡片，采用 MD3 Grid 手风琴平滑收展，不再套在章节外层大卡片内 -->
    <section v-if="hasForeword" class="review-novel__foreword" data-testid="review-literature-foreword">
      <header class="review-novel__foreword-header">
        <div class="review-novel__foreword-title">
          <UIcon name="i-lucide-book-marked" class="size-4 text-[var(--md-sys-color-primary)]" />
          <span>{{ t(`${PREVIEW}.forewordHeading`) }}</span>
        </div>
        <md-text-button v-if="chapters.length > 0" class="review-novel__compact-btn" @click="forewordOpen = !forewordOpen">
          <UIcon
            slot="icon"
            name="i-lucide-chevron-down"
            :class="['review-novel__chevron size-3.5', { 'review-novel__chevron--open': forewordOpen }]"
          />
          {{ t(`${PREVIEW}.${forewordOpen ? 'forewordHide' : 'forewordShow'}`) }}
        </md-text-button>
      </header>
      <div
        class="ui-collapse-grid"
        :data-open="forewordOpen || !chapters.length ? 'true' : 'false'"
        :inert="(!forewordOpen && chapters.length > 0) || undefined"
      >
        <div class="ui-collapse-grid__inner">
          <div class="review-novel__foreword-body">
            <RichTextContent :html="introHtml" variant="reading" reveal-hidden-rules />
          </div>
        </div>
      </div>
    </section>

    <div v-if="!chapters.length && !hasForeword" class="review-novel__empty-card">
      <div class="review-unavailable">
        <UIcon name="i-lucide-book-x" /><span>{{ t(`${PREVIEW}.empty`) }}</span>
      </div>
    </div>

    <template v-else-if="chapters.length">
      <!-- 区块 2：独立阅读控制工具栏（位于章节纸张卡片外部上方，统一收纳目录、单章字数/雷达标签、待改标记与排版浮层） -->
      <div ref="barHostRef" class="review-novel__bar-host">
        <div class="review-novel__toolbar-anchor">
          <header class="review-novel__toolbar">
            <div class="review-novel__toolbar-left">
              <span v-if="chapters.length > 1" ref="tocTriggerWrapRef" class="inline-flex">
                <md-filled-tonal-button
                  class="review-novel__toc-btn"
                  data-testid="review-literature-toc-toggle"
                  :aria-expanded="tocOpen"
                  @click="toggleToc"
                >
                  <UIcon
                    slot="icon"
                    :name="tocOpen ? 'i-lucide-chevron-up' : 'i-lucide-list'"
                    class="review-novel__trigger-icon size-4"
                  />
                  {{ mode === 'single'
                    ? t(`${PREVIEW}.tocTrigger`, { current: activeIndex + 1, total: chapters.length })
                    : t(`${PREVIEW}.showToc`, { count: filteredChapters.length }) }}
                </md-filled-tonal-button>
              </span>

              <div class="review-novel__meta-pills">
                <template v-if="mode === 'single' && active">
                  <span class="review-novel__meta-text">
                    {{ t(`${PREVIEW}.words`, { count: numberFormat.format(active.wordCount) }) }}
                  </span>
                  <span v-if="activeMark" class="review-chip review-chip--strong">
                    {{ t(`${PREVIEW}.marks.${activeMark}`) }}
                  </span>
                  <span
                    v-for="sig in activeSignals"
                    :key="sig"
                    class="review-novel__radar-pill"
                    :data-testid="`review-chapter-radar-${sig}`"
                  >
                    <UIcon :name="radarIcon(sig)" class="size-3" />
                    <span>{{ t(`${PREVIEW}.radar.${sig}`) }}</span>
                  </span>
                </template>
                <span v-if="flaggedIndices.size" class="review-chip review-chip--error" data-testid="review-literature-flagged-count">
                  {{ t(`${PREVIEW}.flaggedCount`, { count: flaggedIndices.size }) }}
                </span>
              </div>
            </div>

            <div class="review-novel__toolbar-right">
              <template v-if="mode === 'single' && active">
                <component
                  :is="isDiffOpen(activeIndex) ? 'md-filled-tonal-button' : 'md-outlined-button'"
                  v-if="canDiffChapter({ chapter: active, index: activeIndex, mark: activeMark })"
                  class="review-novel__compact-btn"
                  data-testid="review-chapter-diff-toggle"
                  @click="toggleDiff({ chapter: active, index: activeIndex, mark: activeMark })"
                >
                  <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                  <UIcon slot="icon" name="i-lucide-git-compare" class="size-3.5" />
                  {{ t(`${PREVIEW}.diff.toggle`) }}
                </component>
                <component
                  :is="isFlagged(activeIndex) ? 'md-filled-tonal-button' : 'md-outlined-button'"
                  :class="['review-novel__compact-btn', { 'review-novel__flag-btn--active': isFlagged(activeIndex) }]"
                  :data-testid="`review-chapter-flag-${activeIndex}`"
                  @click="toggleFlag(activeIndex)"
                >
                  <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                  <UIcon slot="icon" :name="isFlagged(activeIndex) ? 'i-lucide-flag' : 'i-lucide-flag-triangle-right'" class="size-3.5" />
                  {{ isFlagged(activeIndex) ? t(`${PREVIEW}.flagged`) : t(`${PREVIEW}.flagIssue`) }}
                </component>
              </template>

              <div
                v-if="chapters.length > 1"
                class="review-novel__seg-track review-novel__seg-track--pill"
                :style="{ '--seg-cols': 2, '--seg-index': mode === 'stream' ? 1 : 0 }"
                role="group"
                :aria-label="t(`${PREVIEW}.toc`)"
              >
                <span class="review-novel__seg-thumb" aria-hidden="true" />
                <md-text-button
                  class="review-novel__mode-btn"
                  :class="{ 'review-novel__seg-btn--active': mode === 'single' }"
                  :aria-pressed="mode === 'single'"
                  data-testid="review-literature-mode-single"
                  @click="setMode('single')"
                >
                  {{ t(`${PREVIEW}.modes.single`) }}
                </md-text-button>
                <md-text-button
                  class="review-novel__mode-btn"
                  :class="{ 'review-novel__seg-btn--active': mode === 'stream' }"
                  :aria-pressed="mode === 'stream'"
                  data-testid="review-literature-mode-stream"
                  @click="setMode('stream')"
                >
                  {{ t(`${PREVIEW}.modes.stream`) }}
                </md-text-button>
              </div>

              <span ref="typoTriggerWrapRef" class="inline-flex">
                <component
                  :is="typographyOpen || !isDefaultReviewTypography ? 'md-filled-tonal-button' : 'md-text-button'"
                  class="review-novel__aa-btn"
                  data-testid="review-literature-typography-toggle"
                  :aria-label="t(`${PREVIEW}.typography.ariaLabel`)"
                  :title="t(`${PREVIEW}.typography.ariaLabel`)"
                  :aria-expanded="typographyOpen"
                  @click="toggleTypography"
                >
                  {{ t(`${PREVIEW}.typography.button`) }}
                </component>
              </span>
            </div>
          </header>

          <!-- Aa 阅读排版偏好紧凑右锚定浮层（带 MD3 emphasized-decelerate 弹出与滑块胶囊动效） -->
          <Transition name="ui-popover" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.popover">
            <div
              v-show="typographyOpen"
              ref="typoPopoverRef"
              data-origin="top-end"
              :inert="!typographyOpen || undefined"
              class="review-novel__popover review-novel__typography-panel"
              data-testid="review-literature-typography-panel"
            >
              <div class="review-novel__popover-header">
                <strong>{{ t(`${PREVIEW}.typography.heading`) }}</strong>
                <div class="flex items-center gap-0.5">
                  <md-text-button v-if="!isDefaultReviewTypography" class="review-novel__compact-btn" @click="resetReviewTypography">
                    {{ t(`${PREVIEW}.typography.reset`) }}
                  </md-text-button>
                  <md-icon-button class="review-novel__close-btn" :aria-label="t(`${PREVIEW}.hideToc`)" @click="typographyOpen = false">
                    <UIcon name="i-lucide-x" class="size-4" />
                  </md-icon-button>
                </div>
              </div>
              <div class="review-novel__typo-groups">
                <div class="review-novel__typo-group">
                  <span>{{ t(`${PREVIEW}.typography.fontFamily`) }}</span>
                  <div
                    class="review-novel__seg-track"
                    :style="{ '--seg-cols': READER_FONT_FAMILIES.length, '--seg-index': fontFamilyIndex }"
                  >
                    <span class="review-novel__seg-thumb" aria-hidden="true" />
                    <md-text-button
                      v-for="family in READER_FONT_FAMILIES"
                      :key="family"
                      class="review-novel__seg-btn"
                      :class="{ 'review-novel__seg-btn--active': readerPrefs.fontFamily === family }"
                      :aria-pressed="readerPrefs.fontFamily === family"
                      @click="updatePreferences({ fontFamily: family })"
                    >
                      {{ t(`${PREVIEW}.typography.${family}`) }}
                    </md-text-button>
                  </div>
                </div>
                <div class="review-novel__typo-group">
                  <span>{{ t(`${PREVIEW}.typography.fontSize`) }}</span>
                  <div
                    class="review-novel__seg-track"
                    :style="{ '--seg-cols': READER_FONT_SIZES.length, '--seg-index': fontSizeIndex }"
                  >
                    <span class="review-novel__seg-thumb" aria-hidden="true" />
                    <md-text-button
                      v-for="size in READER_FONT_SIZES"
                      :key="size"
                      class="review-novel__seg-btn"
                      :class="{ 'review-novel__seg-btn--active': readerPrefs.fontSize === size }"
                      :aria-pressed="readerPrefs.fontSize === size"
                      @click="updatePreferences({ fontSize: size })"
                    >
                      {{ t(`${PREVIEW}.typography.sizes.${size}`) }}
                    </md-text-button>
                  </div>
                </div>
                <div class="review-novel__typo-group">
                  <span>{{ t(`${PREVIEW}.typography.lineSpacing`) }}</span>
                  <div
                    class="review-novel__seg-track"
                    :style="{ '--seg-cols': READER_LINE_SPACINGS.length, '--seg-index': lineSpacingIndex }"
                  >
                    <span class="review-novel__seg-thumb" aria-hidden="true" />
                    <md-text-button
                      v-for="spacing in READER_LINE_SPACINGS"
                      :key="spacing"
                      class="review-novel__seg-btn"
                      :class="{ 'review-novel__seg-btn--active': readerPrefs.lineSpacing === spacing }"
                      :aria-pressed="readerPrefs.lineSpacing === spacing"
                      @click="updatePreferences({ lineSpacing: spacing })"
                    >
                      {{ t(`${PREVIEW}.typography.spacings.${spacing}`) }}
                    </md-text-button>
                  </div>
                </div>
              </div>
            </div>
          </Transition>

          <!-- 目录左锚定紧凑浮层卡片（34rem 双列浮层 + MD3 emphasized-decelerate 锚点展开动效） -->
          <Transition name="ui-popover" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.popover">
            <div
              v-show="tocOpen"
              ref="tocPopoverRef"
              data-origin="top-start"
              :inert="!tocOpen || undefined"
              class="review-novel__popover review-novel__toc-popover"
              data-testid="review-literature-toc-popover"
            >
              <div class="review-novel__popover-header">
                <div class="flex flex-wrap items-center gap-2">
                  <strong>{{ t(`${PREVIEW}.toc`) }}</strong>
                  <span class="review-chip">{{ filteredChapters.length }} / {{ chapters.length }}</span>
                </div>
                <div class="flex items-center gap-0.5">
                  <md-text-button class="review-novel__compact-btn" @click="tocDescending = !tocDescending">
                    <UIcon slot="icon" :name="tocDescending ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-narrow-wide'" class="size-3.5" />
                    {{ t(`${PREVIEW}.${tocDescending ? 'tocSortDesc' : 'tocSortAsc'}`) }}
                  </md-text-button>
                  <md-icon-button class="review-novel__close-btn" :aria-label="t(`${PREVIEW}.hideToc`)" @click="tocOpen = false">
                    <UIcon name="i-lucide-x" class="size-4" />
                  </md-icon-button>
                </div>
              </div>

              <md-outlined-text-field
                v-if="chapters.length > 6"
                class="review-novel__toc-search"
                data-testid="review-literature-toc-search"
                :placeholder="t(`${PREVIEW}.tocSearchPlaceholder`)"
                :value="tocQuery"
                @input="onTocSearchInput"
              >
                <UIcon slot="leading-icon" name="i-lucide-search" class="size-4" />
              </md-outlined-text-field>

              <p v-if="!displayedTocChapters.length" class="review-novel__toc-empty">
                {{ t(`${PREVIEW}.tocNoMatch`) }}
              </p>
              <md-list v-else class="review-novel__toc" :aria-label="t(`${PREVIEW}.toc`)">
                <md-list-item
                  v-for="item in displayedTocChapters"
                  :key="chapterKey(item.chapter, item.index)"
                  type="button"
                  :data-testid="`review-chapter-${item.index}`"
                  :data-active="item.index === activeIndex || undefined"
                  :data-read="readIndices.has(item.index) || undefined"
                  :class="[
                    'review-novel__toc-item',
                    {
                      'review-novel__chapter--active': item.index === activeIndex,
                      'review-novel__chapter--flagged': isFlagged(item.index)
                    }
                  ]"
                  @click="select(item.index, true)"
                >
                  <span slot="start" class="review-novel__number">
                    <UIcon v-if="readIndices.has(item.index) && item.index !== activeIndex" name="i-lucide-check" class="size-3.5 text-[var(--md-sys-color-primary)]" />
                    <template v-else>{{ item.index + 1 }}</template>
                  </span>
                  <span slot="headline" class="truncate font-medium">{{ item.chapter.title }}</span>
                  <span slot="supporting-text" class="text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t(`${PREVIEW}.words`, { count: numberFormat.format(item.chapter.wordCount) }) }}
                  </span>
                  <span slot="end" class="review-novel__item-badges">
                    <span
                      v-for="sig in chapterSignals(item.chapter, resolveChapterBody(item.chapter))"
                      :key="sig"
                      class="review-novel__radar-icon"
                      :title="t(`${PREVIEW}.radar.${sig}`)"
                    >
                      <UIcon :name="radarIcon(sig)" class="size-3" />
                    </span>
                    <span v-if="isFlagged(item.index)" class="review-novel__flag-dot" :title="t(`${PREVIEW}.flagged`)" />
                    <span v-if="mark(item.chapter)" class="review-chip review-chip--strong" :data-testid="`review-chapter-mark-${item.index}`">
                      {{ t(`${PREVIEW}.marks.${mark(item.chapter)}`) }}
                    </span>
                  </span>
                </md-list-item>
              </md-list>
            </div>
          </Transition>
        </div>

        <!-- 待审修订稿变更聚焦横幅：一键筛选「仅看变更章节」与快跳下一处改动 -->
        <div v-if="changedChapters.length > 0" class="review-novel__revision-bar" data-testid="review-literature-revision-bar">
          <div class="review-novel__revision-summary">
            <UIcon name="i-lucide-git-compare-arrows" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span>{{ t(`${PREVIEW}.revisionSummary`, {
              added: revisionStats.added,
              modified: revisionStats.modified,
              words: numberFormat.format(revisionStats.words)
            }) }}</span>
          </div>
          <div class="review-novel__revision-actions">
            <component
              :is="onlyChanged ? 'md-filled-tonal-button' : 'md-outlined-button'"
              class="review-novel__compact-btn"
              data-testid="review-literature-filter-changed"
              @click="toggleOnlyChanged"
            >
              <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
              <UIcon slot="icon" :name="onlyChanged ? 'i-lucide-layers' : 'i-lucide-filter'" class="size-3.5" />
              {{ onlyChanged
                ? t(`${PREVIEW}.showAllChapters`, { count: chapters.length })
                : t(`${PREVIEW}.onlyChanged`, { count: changedChapters.length }) }}
            </component>
            <md-text-button
              v-if="mode === 'single' && nextChangedIndex !== null"
              class="review-novel__compact-btn"
              data-testid="review-literature-next-changed"
              @click="jumpToNextChanged"
            >
              {{ t(`${PREVIEW}.nextChanged`) }}
              <UIcon slot="icon" name="i-lucide-arrow-right" class="size-3.5" />
            </md-text-button>
          </div>
        </div>
      </div>

      <!-- 区块 3：纯粹章节阅读区块（纸张卡片内仅保留章节标题与正文，操作控件与翻页器全部归位于卡片外） -->
      <Transition name="ui-pane" mode="out-in" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.pane">
        <div v-if="mode === 'single' && active" key="single" class="review-novel__single-stage">
          <article
            class="review-novel__reader"
            :aria-busy="loadingId === active.id"
          >
            <div :key="`chapter-${activeIndex}`" class="review-novel__chapter-sheet ui-pane-in">
              <h3 class="review-novel__chapter-title">{{ active.title }}</h3>

              <p v-if="(loadingId && loadingId === active.id) || (isDiffOpen(activeIndex) && diffLoadingId === active.id)" class="review-novel__state">
                <md-circular-progress indeterminate class="review-novel__spinner" />
                <span>{{ t(`${PREVIEW}.loading`) }}</span>
              </p>
              <LoadErrorState
                v-else-if="loadError && loadError.id === active.id"
                compact
                :pending="loadingId === active.id"
                :message="loadError.message"
                retry-test-id="review-chapter-retry"
                @retry="loadActive"
              />

              <div v-else-if="isDiffOpen(activeIndex) && baselineBodies[active.id] !== undefined" class="review-diff ui-pane-in" data-testid="review-chapter-diff">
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

              <div v-else class="review-novel__prose">
                <RichTextContent :html="activeBody" variant="reading" reveal-hidden-rules data-testid="review-chapter-body">
                  <template #empty>{{ t(`${PREVIEW}.emptyBody`) }}</template>
                </RichTextContent>
              </div>
            </div>
          </article>

          <!-- 独立于书页卡片下方的上下章翻页栏 -->
          <footer v-if="filteredChapters.length > 1" class="review-novel__pager">
            <div class="review-novel__pager-grid">
              <md-outlined-button
                class="review-novel__pager-btn"
                data-testid="review-chapter-prev"
                :disabled="prevFilteredIndex === null || undefined"
                @click="prevFilteredIndex !== null && select(prevFilteredIndex)"
              >
                <UIcon slot="icon" name="i-lucide-arrow-left" class="size-4" />
                {{ prevFilteredItem ? `${t(`${PREVIEW}.previous`)} · ${prevFilteredItem.chapter.title}` : t(`${PREVIEW}.previous`) }}
              </md-outlined-button>

              <md-outlined-button
                trailing-icon
                class="review-novel__pager-btn"
                data-testid="review-chapter-next"
                :disabled="nextFilteredIndex === null || undefined"
                @click="nextFilteredIndex !== null && select(nextFilteredIndex)"
              >
                {{ nextFilteredItem ? `${t(`${PREVIEW}.next`)} · ${nextFilteredItem.chapter.title}` : t(`${PREVIEW}.next`) }}
                <UIcon slot="icon" name="i-lucide-arrow-right" class="size-4" />
              </md-outlined-button>
            </div>
            <p class="review-novel__pager-hint">
              <span>{{ t(`${PREVIEW}.keyboardHint`) }}</span>
            </p>
          </footer>
        </div>

        <!-- 连续流式审阅：每章操作栏独立在卡片外上方，纸张卡片内仅保留章节标题与正文 -->
        <div v-else key="stream" class="review-novel__stream" data-testid="review-literature-stream">
          <LoadErrorState
            v-if="streamError"
            compact
            :pending="streamLoading"
            :message="streamError"
            retry-test-id="review-chapter-retry"
            @retry="loadStreamBatch"
          />

          <div
            v-for="item in streamChapters"
            :key="chapterKey(item.chapter, item.index)"
            class="review-novel__stream-item"
            :data-testid="`review-stream-chapter-${item.index}`"
          >
            <div class="review-novel__stream-bar">
              <div class="review-novel__meta-pills">
                <span class="review-novel__meta-text">
                  #{{ item.index + 1 }} · {{ t(`${PREVIEW}.words`, { count: numberFormat.format(item.chapter.wordCount) }) }}
                </span>
                <span v-if="item.mark" class="review-chip review-chip--strong">{{ t(`${PREVIEW}.marks.${item.mark}`) }}</span>
                <span
                  v-for="sig in chapterSignals(item.chapter, resolveChapterBody(item.chapter))"
                  :key="sig"
                  class="review-novel__radar-pill"
                >
                  <UIcon :name="radarIcon(sig)" class="size-3" />
                  <span>{{ t(`${PREVIEW}.radar.${sig}`) }}</span>
                </span>
              </div>

              <div class="review-novel__chapter-actions">
                <component
                  :is="isDiffOpen(item.index) ? 'md-filled-tonal-button' : 'md-outlined-button'"
                  v-if="canDiffChapter(item)"
                  class="review-novel__compact-btn"
                  @click="toggleDiff(item)"
                >
                  <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                  <UIcon slot="icon" name="i-lucide-git-compare" class="size-3.5" />
                  {{ t(`${PREVIEW}.diff.toggle`) }}
                </component>
                <component
                  :is="isFlagged(item.index) ? 'md-filled-tonal-button' : 'md-outlined-button'"
                  :class="['review-novel__compact-btn', { 'review-novel__flag-btn--active': isFlagged(item.index) }]"
                  :data-testid="`review-chapter-flag-${item.index}`"
                  @click="toggleFlag(item.index)"
                >
                  <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                  <UIcon slot="icon" :name="isFlagged(item.index) ? 'i-lucide-flag' : 'i-lucide-flag-triangle-right'" class="size-3.5" />
                  {{ isFlagged(item.index) ? t(`${PREVIEW}.flagged`) : t(`${PREVIEW}.flagIssue`) }}
                </component>
              </div>
            </div>

            <article class="review-novel__stream-chapter">
              <h3 class="review-novel__chapter-title">{{ item.chapter.title }}</h3>

              <p v-if="streamLoading && resolveChapterBody(item.chapter) === null" class="review-novel__state">
                <md-circular-progress indeterminate class="review-novel__spinner" />
                <span>{{ t(`${PREVIEW}.loading`) }}</span>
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
              <div v-else class="review-novel__prose">
                <RichTextContent :html="resolveChapterBody(item.chapter)" variant="reading" reveal-hidden-rules>
                  <template #empty>{{ t(`${PREVIEW}.emptyBody`) }}</template>
                </RichTextContent>
              </div>
            </article>
          </div>

        <div v-if="remainingStreamCount > 0" class="flex justify-center pt-2">
          <md-outlined-button
            data-testid="review-literature-stream-more"
            :disabled="streamLoading || undefined"
            @click="loadMoreStream"
          >
            <UIcon slot="icon" name="i-lucide-chevrons-down" class="size-4" />
            {{ t(`${PREVIEW}.loadMoreChapters`, { count: Math.min(STREAM_BATCH_SIZE, remainingStreamCount), remaining: remainingStreamCount }) }}
          </md-outlined-button>
        </div>
      </div>
      </Transition>
    </template>
  </section>
</template>

<style scoped>
.review-novel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}

.review-novel__foreword,
.review-novel__empty-card {
  width: 100%;
  min-width: 0;
  padding: 16px 24px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.review-novel__foreword-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.review-novel__foreword-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.review-novel__foreword-body {
  min-width: 0;
  padding-top: 10px;
}

.review-novel__chevron {
  transition: transform var(--ui-duration-standard, 240ms) var(--md-motion-emphasized);
}

.review-novel__chevron--open {
  transform: rotate(180deg);
}

.review-novel__bar-host {
  width: 100%;
  min-width: 0;
  display: grid;
  gap: 10px;
}

.review-novel__toolbar-anchor {
  position: relative;
  display: grid;
  gap: 10px;
}

.review-novel__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 2px 4px;
}

.review-novel__toolbar-left,
.review-novel__toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.review-novel__toolbar-right {
  margin-left: auto;
}

.review-novel__meta-pills {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.review-novel__meta-text {
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.review-novel__toc-btn {
  --md-filled-tonal-button-container-height: 34px;
  --md-filled-tonal-button-label-text-size: 12.5px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 14px;
}

.review-novel__seg-track {
  --seg-pad: 3px;
  --seg-gap: 4px;
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(var(--seg-cols, 2), minmax(0, 1fr));
  align-items: center;
  gap: var(--seg-gap);
  padding: var(--seg-pad);
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.review-novel__seg-track--pill {
  min-width: 7.5rem;
  border-radius: 9999px;
}

.review-novel__seg-thumb {
  position: absolute;
  z-index: 0;
  top: var(--seg-pad);
  bottom: var(--seg-pad);
  left: var(--seg-pad);
  width: calc((100% - 2 * var(--seg-pad) - (var(--seg-cols, 2) - 1) * var(--seg-gap)) / var(--seg-cols, 2));
  border-radius: 9px;
  background: var(--md-sys-color-secondary-container);
  transform: translateX(calc(var(--seg-index, 0) * (100% + var(--seg-gap))));
  transition: transform var(--ui-duration-standard, 240ms) var(--md-motion-emphasized);
  pointer-events: none;
}

.review-novel__seg-track--pill .review-novel__seg-thumb {
  border-radius: 9999px;
}

.review-novel__mode-btn {
  position: relative;
  z-index: 1;
  width: 100%;
  min-width: 0;
  --md-text-button-container-height: 28px;
  --md-text-button-label-text-size: 12px;
  --md-text-button-leading-space: 12px;
  --md-text-button-trailing-space: 12px;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
  --md-text-button-hover-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-focus-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-hover-state-layer-color: var(--md-sys-color-on-surface);
  --md-text-button-pressed-state-layer-color: var(--md-sys-color-primary);
}

.review-novel__seg-btn--active {
  --md-text-button-label-text-color: var(--md-sys-color-on-secondary-container) !important;
  --md-text-button-hover-label-text-color: var(--md-sys-color-on-secondary-container) !important;
  --md-text-button-focus-label-text-color: var(--md-sys-color-on-secondary-container) !important;
  --md-text-button-pressed-label-text-color: var(--md-sys-color-on-secondary-container) !important;
  --md-text-button-hover-state-layer-opacity: 0;
  --md-text-button-focus-state-layer-opacity: 0;
  font-weight: 700;
}

.review-novel__aa-btn {
  min-width: 0;
  --md-filled-tonal-button-container-height: 34px;
  --md-text-button-container-height: 34px;
  --md-filled-tonal-button-label-text-size: 13px;
  --md-text-button-label-text-size: 13px;
  --md-filled-tonal-button-leading-space: 13px;
  --md-filled-tonal-button-trailing-space: 13px;
  --md-text-button-leading-space: 12px;
  --md-text-button-trailing-space: 12px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.review-novel__compact-btn {
  min-width: 0;
  --md-filled-tonal-button-container-height: 30px;
  --md-outlined-button-container-height: 30px;
  --md-text-button-container-height: 30px;
  --md-filled-tonal-button-label-text-size: 12px;
  --md-outlined-button-label-text-size: 12px;
  --md-text-button-label-text-size: 12px;
  --md-filled-tonal-button-leading-space: 10px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-with-leading-icon-leading-space: 9px;
  --md-filled-tonal-button-with-leading-icon-trailing-space: 11px;
  --md-outlined-button-leading-space: 10px;
  --md-outlined-button-trailing-space: 12px;
  --md-outlined-button-with-leading-icon-leading-space: 9px;
  --md-outlined-button-with-leading-icon-trailing-space: 11px;
}

.review-novel__close-btn {
  --md-icon-button-state-layer-height: 32px;
  --md-icon-button-state-layer-width: 32px;
}

.review-novel__revision-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 9px 14px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 38%, var(--md-sys-color-surface-container));
}

.review-novel__revision-summary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
}

.review-novel__revision-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.review-novel__popover {
  position: absolute;
  top: calc(100% + 6px);
  z-index: 30;
  display: grid;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 20px;
  border: 1px solid var(--ef-menu-outline, color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent));
  background: var(--ef-menu-surface, var(--md-sys-color-surface-container-lowest));
  box-shadow:
    0 4px 12px -4px rgba(15, 23, 42, 0.08),
    0 20px 44px -16px var(--ef-menu-shadow-color, rgba(15, 23, 42, 0.22));
}

.review-novel__typography-panel {
  right: 0;
  width: min(19rem, 100%);
}

.review-novel__toc-popover {
  left: 0;
  width: min(34rem, 100%);
}

.review-novel__popover-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.review-novel__popover-header strong {
  font-size: 13.5px;
  font-weight: 700;
}

.review-novel__typo-groups {
  display: grid;
  gap: 10px;
}

.review-novel__typo-group {
  display: grid;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
}

.review-novel__seg-btn {
  position: relative;
  z-index: 1;
  width: 100%;
  min-width: 0;
  --md-text-button-container-height: 30px;
  --md-text-button-container-shape: 9px;
  --md-text-button-label-text-size: 12px;
  --md-text-button-leading-space: 6px;
  --md-text-button-trailing-space: 6px;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
}

.review-novel__toc-search {
  width: 100%;
  --md-outlined-text-field-container-shape: 12px;
}

.review-novel__toc-empty {
  margin: 0;
  padding: 18px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--md-sys-color-on-surface-variant);
}

.review-novel__toc {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  max-height: min(360px, 50vh);
  overflow-y: auto;
  padding: 2px;
  background: transparent;
}

.review-novel__toc md-list-item {
  --md-list-item-two-line-container-height: 52px;
  --md-list-item-leading-space: 12px;
  --md-list-item-trailing-space: 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.review-novel__chapter--active {
  background: var(--md-sys-color-secondary-container) !important;
}

.review-novel__chapter--flagged {
  outline: 1.5px solid color-mix(in srgb, var(--md-sys-color-error) 62%, transparent);
}

.review-novel__number {
  display: inline-flex;
  min-width: 22px;
  align-items: center;
  justify-content: center;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.review-novel__item-badges {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.review-novel__radar-icon {
  display: inline-flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-highest);
}

.review-novel__radar-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--md-sys-color-on-tertiary-container);
  background: color-mix(in srgb, var(--md-sys-color-tertiary-container) 72%, transparent);
}

.review-novel__flag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--md-sys-color-error);
}

.review-novel__single-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}

.review-novel__reader {
  width: 100%;
  min-width: 0;
  padding: 28px 32px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.review-novel__chapter-sheet {
  min-width: 0;
}

.review-novel__chapter-title {
  margin: 0 0 22px;
  font-family: var(--reader-font-family, inherit);
  font-size: clamp(1.3rem, 1.18rem + 0.5vw, 1.6rem);
  font-weight: 800;
  line-height: 1.38;
  letter-spacing: -0.01em;
  color: var(--md-sys-color-on-surface);
}

.review-novel__chapter-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.review-novel__flag-btn--active {
  --md-filled-tonal-button-container-color: var(--md-sys-color-error-container);
  --md-filled-tonal-button-label-text-color: var(--md-sys-color-on-error-container);
  --md-filled-tonal-button-icon-color: var(--md-sys-color-on-error-container);
}

.review-novel__prose :deep(.rich-text-content) {
  font-family: var(--reader-font-family, inherit);
  font-size: var(--reader-font-size, 1.0625rem);
  line-height: var(--reader-line-height, 1.92);
}

.review-novel__pager {
  display: grid;
  gap: 8px;
}

.review-novel__pager-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.review-novel__pager-btn {
  width: 100%;
  --md-outlined-button-container-height: 42px;
  --md-outlined-button-container-shape: 14px;
}

.review-novel__pager-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.review-novel__state {
  display: flex;
  min-height: 160px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 13px;
}

.review-novel__spinner {
  --md-circular-progress-size: 24px;
}

.review-novel__stream {
  width: 100%;
  min-width: 0;
  display: grid;
  gap: 20px;
}

.review-novel__stream-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.review-novel__stream-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 0 4px;
}

.review-novel__stream-chapter {
  min-width: 0;
  padding: 28px 32px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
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
  background: var(--md-sys-color-surface-container);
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
  .review-novel__toolbar-left,
  .review-novel__toolbar-right {
    gap: 6px;
  }

  .review-novel__seg-track--pill {
    min-width: 6.25rem;
  }

  .review-novel__mode-btn {
    --md-text-button-leading-space: 9px;
    --md-text-button-trailing-space: 9px;
  }

  .review-novel__aa-btn {
    --md-filled-tonal-button-leading-space: 10px;
    --md-filled-tonal-button-trailing-space: 10px;
    --md-text-button-leading-space: 9px;
    --md-text-button-trailing-space: 9px;
  }

  .review-novel__toc-popover {
    left: 0;
    right: 0;
    width: 100%;
  }

  .review-novel__typography-panel {
    right: 0;
    left: auto;
    width: min(18.5rem, 100%);
  }

  .review-novel__toc {
    grid-template-columns: 1fr;
    max-height: min(56dvh, 300px);
  }

  .review-novel__pager-grid {
    grid-template-columns: 1fr;
  }

  .review-novel__pager-hint {
    display: none;
  }

  .review-novel__foreword,
  .review-novel__empty-card,
  .review-novel__reader,
  .review-novel__stream-chapter {
    padding: 20px 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .review-novel__chevron,
  .review-novel__seg-thumb {
    transition: none;
  }
}
</style>
