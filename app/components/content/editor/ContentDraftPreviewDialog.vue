<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import ContentCoverBanner from '../detail/ContentCoverBanner.vue'
import RichTextContent from '../../shared/RichTextContent.vue'
import { useMediaAssetAccess } from '../../../composables/media/useMediaAssetAccess'
import { normalizeDraftTags, type ContentDraft } from '../../../features/content/model/draft'
import { literatureChapterWordCount, type LiteratureChapterDraft } from '../../../features/content/model/literatureDraft'
import { CONTENT_TYPE_ICONS } from '../../../features/content/presentation/typeIcons'

const props = defineProps<{
  open: boolean
  draft: ContentDraft
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const coverAccess = useMediaAssetAccess()
const coverFailed = ref(false)
const selectedChapterKey = ref('')

const displayTitle = computed(() => props.draft.title.trim() || t('creator.editor.preview.untitled'))
const displaySummary = computed(() => props.draft.summary.trim())
const normalizedTags = computed(() => normalizeDraftTags(props.draft.tags))
const coverAssetId = computed(() => props.draft.coverAssetId.trim())
const coverUrl = computed(() => (coverAssetId.value && !coverFailed.value ? coverAccess.url.value ?? '' : ''))
const isLiterature = computed(() => props.draft.type === 'LITERATURE')

const literatureChapters = computed<readonly LiteratureChapterDraft[]>(() => (
  props.draft.type === 'LITERATURE' ? props.draft.literature.chapters : []
))
const wordCountCache = new Map<string, { bodyHtml: string | null, wordCount: number, count: number }>()
const chapterWordCounts = computed<Map<string, number>>(() => {
  const counts = new Map<string, number>()
  const activeKeys = new Set<string>()
  for (const chapter of literatureChapters.value) {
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
const totalLiteratureWords = computed(() => {
  let sum = 0
  for (const count of chapterWordCounts.value.values()) sum += count
  return sum
})
const selectedChapter = computed<LiteratureChapterDraft | null>(() => {
  const chapters = literatureChapters.value
  if (!chapters.length) return null
  return chapters.find(chapter => chapter.key === selectedChapterKey.value) ?? chapters[0] ?? null
})

function syncSelectedChapter() {
  const chapters = literatureChapters.value
  if (!chapters.length) {
    selectedChapterKey.value = ''
    return
  }
  if (!chapters.some(chapter => chapter.key === selectedChapterKey.value)) {
    selectedChapterKey.value = chapters[0]!.key
  }
}

function loadCoverIfOpen() {
  if (!props.open) return
  coverFailed.value = false
  const assetId = coverAssetId.value
  if (!assetId) {
    coverAccess.clear()
    return
  }
  void coverAccess.resolve(assetId).catch(() => undefined)
}

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    syncSelectedChapter()
    loadCoverIfOpen()
  }
}, { immediate: true })

watch(coverAssetId, (next, prev) => {
  if (next !== prev) {
    coverAccess.clear()
    coverFailed.value = false
    if (props.open && next) {
      void coverAccess.resolve(next).catch(() => undefined)
    }
  }
})

watch(literatureChapters, () => {
  if (props.open) syncSelectedChapter()
})

function handleCoverError() {
  coverFailed.value = true
}
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="editor-preview-dialog"
    icon="i-lucide-eye"
    :title="t('creator.editor.preview.dialogTitle')"
    max-width="56rem"
    closable
    :close-label="t('creator.editor.preview.close')"
    @close="emit('close')"
  >
    <div class="space-y-6 py-2">
      <!-- Header: title, badges, summary, static tags -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span
            data-testid="editor-preview-type"
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary-container)] px-3 py-1 text-[var(--md-sys-color-on-primary-container)]"
          >
            <UIcon :name="CONTENT_TYPE_ICONS[draft.type]" class="size-3.5" />
            {{ t(`creator.types.${draft.type}.label`) }}
          </span>
          <span
            data-testid="editor-preview-rating"
            class="inline-flex items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 text-[var(--md-sys-color-on-secondary-container)]"
          >
            {{ t(`creator.rating.${draft.rating}`) }}
          </span>
          <span
            data-testid="editor-preview-visibility"
            class="inline-flex items-center rounded-full bg-[var(--md-sys-color-tertiary-container)] px-3 py-1 text-[var(--md-sys-color-on-tertiary-container)]"
          >
            {{ t(`creator.visibility.${draft.visibility}`) }}
          </span>
        </div>

        <h3 data-testid="editor-preview-title" class="break-words text-2xl font-bold leading-snug text-[var(--md-sys-color-on-surface)]">
          {{ displayTitle }}
        </h3>

        <p
          v-if="displaySummary"
          data-testid="editor-preview-summary"
          class="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ displaySummary }}
        </p>

        <div v-if="normalizedTags.length" data-testid="editor-preview-tags" class="flex flex-wrap gap-2">
          <span
            v-for="tag in normalizedTags"
            :key="tag"
            class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)] px-3 py-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]"
          >
            #{{ tag }}
          </span>
        </div>
      </section>

      <!-- Cover image (resolved lazily on open, hidden gracefully on missing/failed URL) -->
      <div
        v-if="coverUrl"
        data-testid="editor-preview-cover"
        :class="isLiterature ? 'w-44 sm:w-52' : 'w-full'"
      >
        <ContentCoverBanner
          :url="coverUrl"
          :alt="displayTitle"
          :variant="isLiterature ? 'book' : 'natural'"
          @error="handleCoverError"
        />
      </div>

      <!-- Body content -->
      <section data-testid="editor-preview-body" class="space-y-2 rounded-2xl bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <h4 v-if="isLiterature" class="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.literature.intro') }}
        </h4>
        <RichTextContent
          :html="draft.bodyHtml"
          reveal-hidden-rules
          :variant="isLiterature ? 'reading' : 'default'"
        >
          <template #empty>
            {{ t('creator.editor.preview.emptyBody') }}
          </template>
        </RichTextContent>
      </section>

      <!-- Type-specific summary section -->
      <section data-testid="editor-preview-type-section" class="space-y-4 rounded-2xl bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <!-- LITERATURE -->
        <template v-if="draft.type === 'LITERATURE'">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('creator.literature.chapters.section') }}
            </h4>
            <span data-testid="editor-preview-literature-summary" class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.literature.chapters.summary', { count: literatureChapters.length, words: totalLiteratureWords }) }}
            </span>
          </div>

          <p v-if="!literatureChapters.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.editor.preview.emptyChapters') }}
          </p>

          <template v-else>
            <ul class="flex flex-wrap gap-2">
              <li
                v-for="(chapter, index) in literatureChapters"
                :key="chapter.key"
                class="max-w-full"
              >
                <button
                  type="button"
                  :data-testid="`editor-preview-chapter-${index}`"
                  :aria-pressed="selectedChapter?.key === chapter.key"
                  class="inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors"
                  :class="selectedChapter?.key === chapter.key
                    ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'"
                  @click="selectedChapterKey = chapter.key"
                >
                  <span class="truncate">{{ index + 1 }}. {{ chapter.title.trim() || t('creator.literature.chapters.untitled') }}</span>
                  <span class="shrink-0 opacity-80">· {{ t('creator.literature.chapters.words', { count: wordCountOf(chapter) }) }}</span>
                </button>
              </li>
            </ul>

            <div
              v-if="selectedChapter"
              data-testid="editor-preview-chapter-content"
              class="space-y-3 border-t border-[var(--md-sys-color-surface-container-highest)] pt-4"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <h5 class="break-words text-lg font-bold text-[var(--md-sys-color-on-surface)]">
                  {{ selectedChapter.title.trim() || t('creator.literature.chapters.untitled') }}
                </h5>
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('creator.literature.chapters.words', { count: wordCountOf(selectedChapter) }) }}
                </span>
              </div>

              <div
                v-if="selectedChapter.bodyHtml === null"
                data-testid="editor-preview-chapter-unloaded"
                class="flex items-start gap-2 rounded-xl bg-[var(--md-sys-color-secondary-container)] p-3 text-sm text-[var(--md-sys-color-on-secondary-container)]"
              >
                <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
                <span>{{ t('creator.editor.preview.chapterUnloaded') }}</span>
              </div>

              <RichTextContent
                v-else
                :html="selectedChapter.bodyHtml"
                reveal-hidden-rules
                variant="reading"
              >
                <template #empty>
                  {{ t('creator.editor.preview.emptyChapterBody') }}
                </template>
              </RichTextContent>
            </div>
          </template>
        </template>

        <!-- VIDEO -->
        <template v-else-if="draft.type === 'VIDEO'">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('creator.video.section') }}
            </h4>
            <span class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ draft.video.episodes.length }}
            </span>
          </div>

          <p v-if="!draft.video.episodes.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.editor.preview.emptyEpisodes') }}
          </p>

          <ol v-else class="space-y-2">
            <li
              v-for="(episode, index) in draft.video.episodes"
              :key="episode.episodeId || index"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 text-sm"
            >
              <span class="min-w-0 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ t('creator.video.episodeNumber', { number: index + 1 }) }} · {{ episode.title.trim() || t('creator.editor.preview.untitledItem') }}
              </span>
              <span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.editor.preview.subtitleCount', { count: episode.subtitles.length }) }}
              </span>
            </li>
          </ol>
        </template>

        <!-- MUSIC -->
        <template v-else-if="draft.type === 'MUSIC'">
          <h4 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('creator.music.section') }}
          </h4>

          <dl
            v-if="draft.music.albumTitle.trim() || draft.music.albumArtist.trim() || draft.music.releaseDate.trim()"
            class="grid gap-2 text-sm sm:grid-cols-3"
          >
            <div v-if="draft.music.albumTitle.trim()" class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.music.albumTitle') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ draft.music.albumTitle.trim() }}
              </dd>
            </div>
            <div v-if="draft.music.albumArtist.trim()" class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.music.albumArtist') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ draft.music.albumArtist.trim() }}
              </dd>
            </div>
            <div v-if="draft.music.releaseDate.trim()" class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.music.releaseDate') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ draft.music.releaseDate.trim() }}
              </dd>
            </div>
          </dl>

          <p v-if="!draft.music.tracks.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.editor.preview.emptyTracks') }}
          </p>

          <ol v-else class="space-y-2">
            <li
              v-for="(track, index) in draft.music.tracks"
              :key="track.trackId || index"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 text-sm"
            >
              <span class="min-w-0 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                D{{ track.discNumber }}-{{ String(track.trackNumber).padStart(2, '0') }} · {{ track.title.trim() || t('creator.editor.preview.untitledItem') }}
              </span>
              <span v-if="track.artist.trim()" class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ track.artist.trim() }}
              </span>
            </li>
          </ol>
        </template>

        <!-- GALLERY -->
        <template v-else-if="draft.type === 'GALLERY'">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('creator.gallery.section') }}
            </h4>
            <span class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.gallery.layout') }}: {{ t(`creator.gallery.layouts.${draft.gallery.layout}`) }} · {{ t('creator.editor.preview.imageCount', { count: draft.gallery.images.length }) }}
            </span>
          </div>

          <p v-if="!draft.gallery.images.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.editor.preview.emptyImages') }}
          </p>

          <ol v-else class="space-y-2">
            <li
              v-for="(image, index) in draft.gallery.images"
              :key="image.imageId || image.assetId || index"
              class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 text-sm"
            >
              <div class="flex flex-wrap items-center gap-2 font-medium text-[var(--md-sys-color-on-surface)]">
                <span>{{ t('creator.gallery.imageNumber', { number: index + 1 }) }}</span>
                <span v-if="image.title.trim()" class="truncate">· {{ image.title.trim() }}</span>
              </div>
              <p class="mt-0.5 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ image.caption.trim() || t('creator.editor.preview.noCaption') }}
              </p>
            </li>
          </ol>
        </template>

        <!-- GAME -->
        <template v-else-if="draft.type === 'GAME'">
          <h4 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('creator.game.infoSection') }}
          </h4>

          <dl class="grid gap-2 text-sm sm:grid-cols-3">
            <div class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.game.developer') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ draft.game.developer.trim() || t('creator.common.notAvailable') }}
              </dd>
            </div>
            <div class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.game.engine') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ draft.game.engine.trim() || t('creator.common.notAvailable') }}
              </dd>
            </div>
            <div class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.game.showcase.section') }}
              </dt>
              <dd class="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                {{ t('creator.editor.preview.mediaCount', { count: draft.game.media.length }) }}
              </dd>
            </div>
          </dl>

          <div class="space-y-2 pt-1">
            <h5 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('creator.game.releasesSection') }}
            </h5>
            <p v-if="!draft.game.releases.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.editor.preview.emptyReleases') }}
            </p>
            <ol v-else class="space-y-2">
              <li
                v-for="release in draft.game.releases"
                :key="release.key"
                class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 text-sm"
              >
                <span class="min-w-0 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                  {{ release.versionName.trim() || t('creator.game.unnamedRelease') }}
                  <span v-if="release.releaseDate.trim()" class="ml-1.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ release.releaseDate.trim() }}</span>
                </span>
                <span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('creator.editor.preview.releaseResources', { packages: release.packages.length, links: release.links.length }) }}
                </span>
              </li>
            </ol>
          </div>
        </template>
      </section>
    </div>

    <template #actions>
      <button type="button" data-testid="editor-preview-close" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('creator.editor.preview.close') }}
      </button>
    </template>
  </ModalDialog>
</template>
