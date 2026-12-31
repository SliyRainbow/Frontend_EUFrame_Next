<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ContentRichTextEditor from './ContentRichTextEditor.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import UMdSelect from '../../ui/UMdSelect.vue'
import { fetchEditableChapterBody } from '../../../features/content/api/authoring'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import {
  createLiteratureChapter,
  LITERATURE_CHAPTER_MAX_BODY,
  LITERATURE_CHAPTER_MAX_TITLE,
  literatureChapterWordCount,
  withLoadedBody,
  type LiteratureChapterDraft
} from '../../../features/content/model/literatureDraft'
import type { ContentDraftValidationIssue } from '../../../features/content/model/draft'
import { resolveErrorMessage } from '../../../utils/errorMessage'

/**
 * 小说的章节：左边目录（增删、调整顺序），右边写当前这一章。章节随作品一起保存、提交，没有单独的章节页。
 *
 * 长篇的正文按需加载：打开某一章时才去取它的正文，取回的正文就是这一章的原样（不算改动）。
 * 作品发布着的时候，还没发布过的章节标出来——它们随修订稿通过才会出现在读者的目录里。
 */
const props = withDefaults(defineProps<{
  articleId: string | null
  chapters: LiteratureChapterDraft[]
  issues?: ContentDraftValidationIssue[]
  /** 作品已发布：新章节要随修订稿通过才对读者可见 */
  published?: boolean
  ebookPolicy?: DownloadPolicy
  fetchBody?: typeof fetchEditableChapterBody
}>(), {
  issues: () => [],
  published: false,
  ebookPolicy: 'ALLOW',
  fetchBody: undefined
})

const emit = defineEmits<{
  'update:chapters': [chapters: LiteratureChapterDraft[]]
  'update:ebookPolicy': [policy: DownloadPolicy]
  'images-pending': [pending: boolean]
}>()

const { t, locale } = useI18n()
const config = useRuntimeConfig()
const selectedKey = ref(props.chapters[0]?.key ?? '')
const removing = ref<LiteratureChapterDraft | null>(null)
const loadingKey = ref('')
const loadError = ref<{ key: string, message: string } | null>(null)
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

function onEbookPolicyChange(next: string) {
  if (isDownloadPolicy(next)) emit('update:ebookPolicy', next)
}

const selectedIndex = computed(() => props.chapters.findIndex(chapter => chapter.key === selectedKey.value))
const selected = computed(() => props.chapters[selectedIndex.value] ?? null)
const wordCountCache = new Map<string, { bodyHtml: string | null, wordCount: number, count: number }>()
const chapterWordCounts = computed<Map<string, number>>(() => {
  const counts = new Map<string, number>()
  const activeKeys = new Set<string>()
  for (const chapter of props.chapters) {
    activeKeys.add(chapter.key)
    const cached = wordCountCache.get(chapter.key)
    if (
      cached
      && cached.bodyHtml === chapter.bodyHtml
      && (chapter.bodyHtml !== null || cached.wordCount === chapter.wordCount)
    ) {
      counts.set(chapter.key, cached.count)
      continue
    }
    const count = literatureChapterWordCount(chapter)
    wordCountCache.set(chapter.key, { bodyHtml: chapter.bodyHtml, wordCount: chapter.wordCount, count })
    counts.set(chapter.key, count)
  }
  for (const key of wordCountCache.keys()) {
    if (!activeKeys.has(key)) wordCountCache.delete(key)
  }
  return counts
})
function wordCountOf(chapter: LiteratureChapterDraft): number {
  return chapterWordCounts.value.get(chapter.key) ?? literatureChapterWordCount(chapter)
}
const totalWords = computed(() => {
  let sum = 0
  for (const count of chapterWordCounts.value.values()) sum += count
  return sum
})
const listIssue = computed(() => props.issues.find(issue => issue.path === 'literature.chapters'))

function issueFor(index: number, field: 'title' | 'bodyHtml'): ContentDraftValidationIssue | undefined {
  return props.issues.find(issue => issue.path === `literature.chapters.${index}.${field}`)
}

function hasIssue(index: number): boolean {
  return props.issues.some(issue => issue.path.startsWith(`literature.chapters.${index}.`))
}

function replace(key: string, next: LiteratureChapterDraft) {
  emit('update:chapters', props.chapters.map(chapter => chapter.key === key ? next : chapter))
}

function update(patch: Partial<Pick<LiteratureChapterDraft, 'title' | 'bodyHtml'>>) {
  const chapter = selected.value
  if (chapter) replace(chapter.key, { ...chapter, ...patch })
}

function addChapter() {
  const chapter = createLiteratureChapter(t('creator.literature.chapters.defaultTitle', { number: props.chapters.length + 1 }))
  emit('update:chapters', [...props.chapters, chapter])
  selectedKey.value = chapter.key
}

function move(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= props.chapters.length) return
  const next = [...props.chapters]
  const current = next[index]
  const replacement = next[target]
  if (!current || !replacement) return
  next[index] = replacement
  next[target] = current
  emit('update:chapters', next)
}

/** 空的新章节直接删；有内容的、已经保存过的章节先确认——删了要保存作品才生效，但写好的内容一点就没了 */
function requestRemove(chapter: LiteratureChapterDraft) {
  if (!chapter.chapterId && !chapter.bodyHtml?.trim()) remove(chapter)
  else removing.value = chapter
}

function remove(chapter: LiteratureChapterDraft) {
  removing.value = null
  const index = props.chapters.findIndex(item => item.key === chapter.key)
  const next = props.chapters.filter(item => item.key !== chapter.key)
  emit('update:chapters', next)
  if (selectedKey.value === chapter.key) selectedKey.value = next[Math.min(index, next.length - 1)]?.key ?? ''
}

async function loadBody(chapter: LiteratureChapterDraft) {
  if (chapter.bodyHtml !== null || !chapter.chapterId || !props.articleId || loadingKey.value === chapter.key) return
  loadingKey.value = chapter.key
  loadError.value = null
  try {
    const fetchBody = props.fetchBody ?? fetchEditableChapterBody
    const bodyHtml = await fetchBody(props.articleId, chapter.chapterId, { apiBase: config.public.apiBase as string | undefined })
    const current = props.chapters.find(item => item.key === chapter.key)
    if (current && current.bodyHtml === null) replace(chapter.key, withLoadedBody(current, bodyHtml))
  } catch (error) {
    loadError.value = { key: chapter.key, message: resolveErrorMessage(error, t, 'creator.literature.chapters.loadFailed') }
  } finally {
    if (loadingKey.value === chapter.key) loadingKey.value = ''
  }
}

// 目录变了（保存后重新载入、删掉了当前章）仍要有一章是打开的
watch(() => props.chapters.map(chapter => chapter.key), (keys) => {
  if (!keys.includes(selectedKey.value)) selectedKey.value = keys[0] ?? ''
})
watch(selected, (chapter) => { if (chapter) void loadBody(chapter) }, { immediate: true })
</script>

<template>
  <section data-testid="literature-chapters-editor" class="space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-base font-semibold">
          {{ t('creator.literature.chapters.section') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.literature.chapters.summary', { count: chapters.length, words: numberFormat.format(totalWords) }) }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <div class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-surface-container-low)] pl-3.5 pr-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <UIcon name="i-lucide-book-down" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span>{{ t('download.groups.ebook') }}</span>
          <UMdSelect
            size="xs"
            :model-value="ebookPolicy"
            :options="downloadOptions"
            :aria-label="t('download.settings.permissionFor', { name: t('download.groups.ebook') })"
            test-id="literature-ebook-policy"
            @update:model-value="onEbookPolicyChange"
          />
        </div>
        <button data-testid="literature-chapter-add" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="addChapter">
          <UIcon name="i-lucide-plus" class="size-4" />
          {{ t('creator.literature.chapters.add') }}
        </button>
      </div>
    </header>

    <p v-if="listIssue" data-testid="literature-chapters-issue" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
      {{ t(`creator.literature.chapters.issues.${listIssue.code}`) }}
    </p>

    <button v-if="!chapters.length" data-testid="literature-chapter-empty" type="button" class="flex min-h-24 w-full items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)]" @click="addChapter">
      <UIcon name="i-lucide-circle-plus" class="size-5" />
      {{ t('creator.literature.chapters.empty') }}
    </button>

    <div v-else class="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
      <nav :aria-label="t('creator.literature.chapters.toc')" class="lg:sticky lg:top-20">
        <ol data-testid="literature-chapter-list" class="max-h-48 divide-y divide-[var(--md-sys-color-outline-variant)] overflow-y-auto rounded-lg bg-[var(--md-sys-color-surface-container-low)] sm:max-h-64 lg:max-h-[calc(100dvh-12rem)]">
          <li v-for="(chapter, index) in chapters" :key="chapter.key" :data-testid="`literature-chapter-${index}`" class="flex items-center gap-1 pr-1">
            <button
              type="button"
              :data-testid="`literature-chapter-open-${index}`"
              class="min-w-0 flex-1 px-3 py-2.5 text-left"
              :class="chapter.key === selectedKey ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' : 'hover:bg-[var(--md-sys-color-surface-container-high)]'"
              :aria-current="chapter.key === selectedKey ? 'true' : undefined"
              @click="selectedKey = chapter.key"
            >
              <span class="flex items-center gap-2">
                <span class="shrink-0 text-xs opacity-70">{{ index + 1 }}</span>
                <span class="truncate text-sm font-medium">{{ chapter.title.trim() || t('creator.literature.chapters.untitled') }}</span>
                <UIcon v-if="hasIssue(index)" name="i-lucide-circle-alert" class="size-4 shrink-0 text-[var(--md-sys-color-error)]" :aria-label="t('creator.literature.chapters.hasIssue')" />
              </span>
              <span class="mt-0.5 flex items-center gap-2 text-xs opacity-70">
                <span>{{ t('creator.literature.chapters.words', { count: numberFormat.format(wordCountOf(chapter)) }) }}</span>
                <span v-if="published && !chapter.publishedAt" data-testid="literature-chapter-unpublished">· {{ t('creator.literature.chapters.unpublished') }}</span>
              </span>
            </button>
            <div class="flex shrink-0 flex-col">
              <button type="button" class="chapter-icon-button" :disabled="index === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="move(index, -1)">
                <UIcon name="i-lucide-chevron-up" class="size-4" />
              </button>
              <button type="button" class="chapter-icon-button" :disabled="index === chapters.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="move(index, 1)">
                <UIcon name="i-lucide-chevron-down" class="size-4" />
              </button>
            </div>
            <button type="button" :data-testid="`literature-chapter-remove-${index}`" class="chapter-icon-button chapter-icon-button--danger" :title="t('creator.literature.chapters.remove')" :aria-label="t('creator.literature.chapters.remove')" @click="requestRemove(chapter)">
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </button>
          </li>
        </ol>
      </nav>

      <div v-if="selected" data-testid="literature-chapter-panel" class="min-w-0 space-y-4">
        <label class="block space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.literature.chapters.title', { number: selectedIndex + 1 }) }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
          <input
            :value="selected.title"
            data-testid="literature-chapter-title-input"
            :maxlength="LITERATURE_CHAPTER_MAX_TITLE"
            :aria-invalid="Boolean(issueFor(selectedIndex, 'title'))"
            class="h-12 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-4 text-base font-medium outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
            :placeholder="t('creator.literature.chapters.titlePlaceholder')"
            @input="update({ title: ($event.target as HTMLInputElement).value })"
          >
          <span v-if="issueFor(selectedIndex, 'title')" class="block text-xs text-[var(--md-sys-color-error)]">{{ t(`creator.validation.${issueFor(selectedIndex, 'title')?.code}`) }}</span>
        </label>

        <div class="space-y-1.5">
          <span class="flex items-center justify-between gap-3 text-sm font-medium leading-5">
            <span>{{ t('creator.literature.chapters.body') }}</span>
            <span data-testid="literature-chapter-word-count" class="font-normal text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.literature.chapters.words', { count: numberFormat.format(wordCountOf(selected)) }) }}
            </span>
          </span>
          <LoadErrorState v-if="loadError?.key === selected.key" data-testid="literature-chapter-load-error" compact :pending="loadingKey === selected.key" :message="loadError?.message" @retry="loadBody(selected)" />
          <div v-else-if="selected.bodyHtml === null" data-testid="literature-chapter-loading" class="ef-shimmer min-h-[24rem] rounded-lg" aria-busy="true">
            <span class="sr-only">{{ t('creator.literature.chapters.loading') }}</span>
          </div>
          <ClientOnly v-else>
            <ContentRichTextEditor
              :key="selected.key"
              hidden-content
              :model-value="selected.bodyHtml"
              :error="issueFor(selectedIndex, 'bodyHtml') ? t(`creator.validation.${issueFor(selectedIndex, 'bodyHtml')?.code}`) : false"
              :max-length="LITERATURE_CHAPTER_MAX_BODY"
              images="upload"
              :placeholder="t('creator.literature.chapters.bodyPlaceholder')"
              test-id="literature-chapter-body-input"
              @update:model-value="update({ bodyHtml: $event })"
              @images-pending="emit('images-pending', $event)"
            />
            <template #fallback>
              <div class="min-h-[24rem] rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)]" aria-busy="true">
                <span class="sr-only">{{ t('creator.editor.richText.loading') }}</span>
              </div>
            </template>
          </ClientOnly>
        </div>
      </div>
    </div>

    <ModalDialog :open="removing !== null" data-testid="literature-chapter-remove-dialog" icon="i-lucide-trash-2" :title="t('creator.literature.chapters.confirmRemoveTitle')" @close="removing = null">
      <p class="ui-dialog-lead">
        {{ t('creator.literature.chapters.confirmRemove', { title: removing?.title ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="removing = null">
          {{ t('creator.literature.chapters.cancel') }}
        </button>
        <button type="button" data-testid="literature-chapter-remove-confirm" class="ui-dialog-btn ui-dialog-btn--danger" @click="removing && remove(removing)">
          {{ t('creator.literature.chapters.confirm') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.chapter-icon-button { display: grid; width: 2rem; height: 2rem; place-items: center; border-radius: 9999px; color: var(--md-sys-color-on-surface-variant); }
.chapter-icon-button:hover:not(:disabled) { background: var(--md-sys-color-surface-container-high); }
.chapter-icon-button:disabled { opacity: 0.38; }
.chapter-icon-button--danger { color: var(--md-sys-color-error); }
</style>
