<script setup lang="ts">
/**
 * 审核员线上内容修订工作区：
 * 与预览态保持一致的「左主栏 + 右侧栏（368px）」双栏空间结构，并与前台投稿器能力全面对齐。
 * 左栏支持：
 * - 标题、内容分级、可见范围、简介、子分类（按单选/多选维度）与作品标签；
 * - 各品类专属元数据（游戏开发团队/引擎/首发日期、音乐专辑/艺人/发行日期、图集排版方式）；
 * - 多章小说按章标题与正文修订（支持权限隐藏块）；
 * - 作品正文/导读富文本编辑（支持权限隐藏块）；
 * - 资源下载与权限控制（电子书导出门槛、游戏网盘链接门槛、逐项/批量文件下载条件与独立下载附件）；
 * - 文章附件与同类型媒体引用替换。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ContentRichTextEditor from '../../content/editor/ContentRichTextEditor.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ReviewDownloadEditor, {
  type ModeratorDownloadResourceItem,
  type ModeratorGameLinkItem
} from './ReviewDownloadEditor.vue'
import ReviewMediaEditor from './ReviewMediaEditor.vue'
import type { ContentArticleDetail, LiteratureChapterEntry } from '../../../features/content/model/content-article'
import type { DownloadPolicy } from '../../../features/content/model/content-download-settings'
import type { ContentReviewDetail, ReviewMediaItem } from '../../../features/content/model/content-review'
import {
  fetchReviewChapter,
  type ModeratorAttachmentPayload,
  type ModeratorChapterRevisionPayload,
  type ModeratorMediaReplacementPayload,
  type ModeratorRevisionPayload
} from '../../../features/content/api/content-review'
import {
  fetchContentTaxonomy,
  type ContentTaxonomyDimension,
  type ContentTaxonomyTerm
} from '../../../features/content/api/content-taxonomy'
import { resolveErrorMessage } from '../../../utils/error-message'

interface ChapterEditState {
  originalTitle: string
  originalBodyHtml: string
  title: string
  bodyHtml: string
  loaded: boolean
}

type GalleryLayoutStyle = 'MASONRY' | 'GRID' | 'SLIDESHOW'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  busy?: boolean
  fetchChapter?: typeof fetchReviewChapter
  fetchTaxonomy?: typeof fetchContentTaxonomy
}>(), {
  busy: false,
  fetchChapter: undefined,
  fetchTaxonomy: undefined
})
const emit = defineEmits<{ cancel: [], save: [payload: ModeratorRevisionPayload] }>()

const EDITOR = 'admin.content.review.moderatorEditor'
const INSPECTOR = 'admin.content.review.inspector'
const MAX_TAGS = 30
const ATTACHMENT_ROLES = new Set(['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION'])
const RATING_VALUES: ReadonlyArray<ContentArticleDetail['rating']> = ['GENERAL', 'TEEN', 'MATURE', 'ADULT']
const VISIBILITY_VALUES: ReadonlyArray<ContentArticleDetail['visibility']> = ['PUBLIC', 'MEMBERS_ONLY', 'PRIVATE', 'UNLISTED']
const GALLERY_LAYOUTS: ReadonlyArray<GalleryLayoutStyle> = ['MASONRY', 'GRID', 'SLIDESHOW']

const { t, te, locale } = useI18n()
const config = useRuntimeConfig()
const tagInput = ref('')

const ratingOptions = computed(() => RATING_VALUES.map(value => ({
  value,
  label: t(`creator.rating.${value}`)
})))
const visibilityOptions = computed(() => VISIBILITY_VALUES.map(value => ({
  value,
  label: t(`creator.visibility.${value}`)
})))
const galleryLayoutOptions = computed(() => GALLERY_LAYOUTS.map(value => ({
  value,
  label: t(`creator.gallery.layouts.${value}`)
})))

const draft = reactive({
  title: '',
  summary: '',
  bodyHtml: '',
  coverAssetId: null as string | null,
  rating: 'GENERAL' as ContentArticleDetail['rating'],
  visibility: 'PUBLIC' as ContentArticleDetail['visibility'],
  tags: [] as string[],
  taxonomyTermIds: [] as string[],
  attachments: [] as ModeratorAttachmentPayload[],
  replacements: [] as ModeratorMediaReplacementPayload[],
  downloadResources: [] as ModeratorDownloadResourceItem[],
  ebookPolicy: 'ALLOW' as DownloadPolicy,
  gameLinks: [] as ModeratorGameLinkItem[],
  gameDeveloper: '',
  gameEngine: '',
  gameReleaseDate: '',
  musicAlbumTitle: '',
  musicAlbumArtist: '',
  musicReleaseDate: '',
  galleryLayout: 'MASONRY' as GalleryLayoutStyle,
  note: ''
})

/** 初始快照：用于仅在审核员实际改动子分类、下载规则或网盘门槛时提交对应增量字段 */
const initialTaxonomyFingerprint = ref('')
const initialDownloadsFingerprint = ref('')
const initialGameLinksFingerprint = ref('')
const taxonomyDimensions = ref<ContentTaxonomyDimension[]>([])

/** 多章小说按需加载与脏章节追踪状态 */
const selectedChapterId = ref('')
const chapterLoadingId = ref('')
const chapterLoadError = ref<string | null>(null)
const chapterStates = ref<Record<string, ChapterEditState>>({})

const literatureChapters = computed<LiteratureChapterEntry[]>(() => (
  props.detail.current.content.kind === 'LITERATURE'
    ? props.detail.current.content.chapters.filter(item => Boolean(item.id))
    : []
))

const activeChapterState = computed(() => (
  selectedChapterId.value ? chapterStates.value[selectedChapterId.value] ?? null : null
))

const dirtyChapters = computed<ModeratorChapterRevisionPayload[]>(() => {
  const result: ModeratorChapterRevisionPayload[] = []
  for (const entry of literatureChapters.value) {
    const state = chapterStates.value[entry.id]
    if (!state || !state.loaded) continue
    const trimmedTitle = state.title.trim()
    if (trimmedTitle !== state.originalTitle || state.bodyHtml !== state.originalBodyHtml) {
      result.push({
        chapterId: entry.id,
        title: trimmedTitle,
        bodyHtml: state.bodyHtml
      })
    }
  }
  return result
})

const hasInvalidChapter = computed(() => dirtyChapters.value.some(item => !item.title))
const gameDateInvalid = computed(() => (
  props.detail.type === 'GAME'
  && Boolean(draft.gameReleaseDate.trim())
  && !ISO_DATE_PATTERN.test(draft.gameReleaseDate.trim())
))
const musicDateInvalid = computed(() => (
  props.detail.type === 'MUSIC'
  && Boolean(draft.musicReleaseDate.trim())
  && !ISO_DATE_PATTERN.test(draft.musicReleaseDate.trim())
))

const currentTaxonomyFingerprint = computed(() => [...draft.taxonomyTermIds].sort().join(','))
const currentDownloadsFingerprint = computed(() => JSON.stringify({
  ebookPolicy: draft.ebookPolicy,
  resources: draft.downloadResources.map(item => `${item.assetId}:${item.policy}`)
}))
const currentGameLinksFingerprint = computed(() => JSON.stringify(
  draft.gameLinks.map(link => `${link.linkId}:${link.downloadPolicy}`)
))

/**
 * 聚合可选封面图片：过滤未就绪项与系统生成的图集缩略图，并按素材 ID 严格去重。
 */
const imageOptions = computed<ReviewMediaItem[]>(() => {
  const unique = new Map<string, ReviewMediaItem>()
  for (const media of props.detail.media) {
    if (media.mediaKind !== 'IMAGE' || media.status !== 'READY') continue
    if (media.role === 'GALLERY_THUMBNAIL' && media.id !== draft.coverAssetId) continue
    const existing = unique.get(media.id)
    if (!existing || media.role === 'COVER') {
      unique.set(media.id, media)
    }
  }
  return [...unique.values()]
})

const selectedCoverUrl = computed(() => {
  if (!draft.coverAssetId) return null
  return imageOptions.value.find(item => item.id === draft.coverAssetId)?.previewUrl ?? props.detail.current.cover?.url ?? null
})
const authorName = computed(() => props.detail.author.nickname || props.detail.author.username)
const canSave = computed(() => (
  Boolean(draft.title.trim() && draft.note.trim())
  && !hasInvalidChapter.value
  && !gameDateInvalid.value
  && !musicDateInvalid.value
  && !chapterLoadingId.value
  && !props.busy
))

watch(() => [props.detail.id, props.detail.version], reset, { immediate: true })
watch(() => props.detail.type, loadTaxonomyCatalog, { immediate: true })

function buildDownloadResources(current: ContentArticleDetail, mediaList: ReviewMediaItem[]): ModeratorDownloadResourceItem[] {
  const saved = new Map((current.downloads?.resources ?? []).map(item => [item.assetId, item]))
  const mediaById = new Map(mediaList.map(item => [item.id, item]))
  const items = new Map<string, ModeratorDownloadResourceItem>()

  const roleText = (role: string) => {
    const key = `${INSPECTOR}.roles.${role}`
    return te(key) ? t(key) : role
  }

  const register = (assetId: string | null | undefined, fallbackTitle: string, role: string) => {
    if (!assetId || items.has(assetId)) return
    const savedItem = saved.get(assetId)
    const media = mediaById.get(assetId)
    items.set(assetId, {
      assetId,
      filename: savedItem?.filename || fallbackTitle || media?.originalFilename || `#${assetId}`,
      roleLabel: roleText(role),
      policy: savedItem?.policy ?? 'ALLOW',
      attached: false
    })
  }

  register(current.cover?.id, t(`${INSPECTOR}.roles.COVER`), 'COVER')
  switch (current.content.kind) {
    case 'VIDEO':
      for (const ep of current.content.episodes) {
        register(ep.source.id, ep.title, 'VIDEO')
        register(ep.poster?.id, '', 'POSTER')
        for (const sub of ep.subtitles) register(sub.source.id, sub.label, 'SUBTITLE')
      }
      break
    case 'MUSIC':
      for (const tr of current.content.tracks) {
        register(tr.source.id, tr.title, 'AUDIO')
        register(tr.cover?.id, '', 'TRACK_COVER')
        for (const lyr of tr.lyrics) register(lyr.source?.id, lyr.languageTag, 'LYRICS')
      }
      break
    case 'GALLERY':
      for (const img of current.content.images) {
        register(img.source.id, img.title, 'GALLERY_IMAGE')
      }
      break
    case 'GAME':
      for (const rel of current.content.releases) {
        for (const pkg of rel.packages) {
          register(pkg.source.id, pkg.label || pkg.fileName, 'GAME_PACKAGE')
        }
      }
      break
    case 'LITERATURE':
      break
  }

  for (const savedItem of saved.values()) {
    if (!items.has(savedItem.assetId)) {
      const media = mediaById.get(savedItem.assetId)
      items.set(savedItem.assetId, {
        assetId: savedItem.assetId,
        filename: savedItem.filename || media?.originalFilename || `#${savedItem.assetId}`,
        roleLabel: t('download.settings.attachments'),
        policy: savedItem.policy,
        attached: true
      })
    }
  }
  return [...items.values()]
}

function buildGameLinks(current: ContentArticleDetail): ModeratorGameLinkItem[] {
  if (current.content.kind !== 'GAME') return []
  const links: ModeratorGameLinkItem[] = []
  for (const release of current.content.releases) {
    const releaseName = release.versionName || t('admin.content.review.preview.game.unnamedRelease')
    for (const link of release.links) {
      if (!link.id) continue
      links.push({
        linkId: link.id,
        releaseName,
        label: link.label,
        host: link.host,
        downloadPolicy: link.downloadPolicy ?? 'ALLOW'
      })
    }
  }
  return links
}

async function loadTaxonomyCatalog() {
  const loader = props.fetchTaxonomy ?? (import.meta.client ? fetchContentTaxonomy : null)
  if (!loader) {
    taxonomyDimensions.value = []
    return
  }
  try {
    const catalog = await loader({
      type: props.detail.type,
      activeOnly: true,
      apiBase: config.public.apiBase as string | undefined
    })
    taxonomyDimensions.value = catalog.dimensions.filter(dimension => dimension.terms.length > 0)
  } catch {
    taxonomyDimensions.value = []
  }
}

function reset() {
  const current = props.detail.current
  draft.title = current.title
  draft.summary = current.summary
  draft.bodyHtml = current.bodyHtml
  draft.coverAssetId = current.cover?.id ?? null
  draft.rating = current.rating
  draft.visibility = current.visibility
  draft.tags = [...current.tags]
  draft.taxonomyTermIds = current.taxonomy.map(item => item.termId)
  draft.attachments = props.detail.media.filter(media => ATTACHMENT_ROLES.has(media.role)).map(media => ({
    assetId: media.id, role: media.role as ModeratorAttachmentPayload['role'], caption: media.caption ?? media.originalFilename ?? undefined
  }))
  draft.replacements = []
  draft.downloadResources = buildDownloadResources(current, props.detail.media)
  draft.ebookPolicy = current.downloads?.ebookPolicy ?? 'ALLOW'
  draft.gameLinks = buildGameLinks(current)
  draft.gameDeveloper = current.content.kind === 'GAME' ? current.content.developer : ''
  draft.gameEngine = current.content.kind === 'GAME' ? current.content.engine : ''
  draft.gameReleaseDate = current.content.kind === 'GAME' ? (current.content.releaseDate ?? '') : ''
  draft.musicAlbumTitle = current.content.kind === 'MUSIC' ? current.content.albumTitle : ''
  draft.musicAlbumArtist = current.content.kind === 'MUSIC' ? current.content.albumArtist : ''
  draft.musicReleaseDate = current.content.kind === 'MUSIC' ? (current.content.releaseDate ?? '') : ''
  draft.galleryLayout = current.content.kind === 'GALLERY' ? current.content.layoutStyle : 'MASONRY'
  draft.note = ''
  tagInput.value = ''

  initialTaxonomyFingerprint.value = currentTaxonomyFingerprint.value
  initialDownloadsFingerprint.value = currentDownloadsFingerprint.value
  initialGameLinksFingerprint.value = currentGameLinksFingerprint.value

  const states: Record<string, ChapterEditState> = {}
  if (current.content.kind === 'LITERATURE') {
    for (const chapter of current.content.chapters) {
      if (!chapter.id) continue
      states[chapter.id] = {
        originalTitle: chapter.title,
        originalBodyHtml: chapter.bodyHtml ?? '',
        title: chapter.title,
        bodyHtml: chapter.bodyHtml ?? '',
        loaded: chapter.bodyHtml !== undefined
      }
    }
    const firstId = current.content.chapters.find(item => Boolean(item.id))?.id ?? ''
    selectedChapterId.value = firstId
    chapterStates.value = states
    chapterLoadError.value = null
    if (firstId) {
      void ensureChapterLoaded(firstId)
    }
  } else {
    selectedChapterId.value = ''
    chapterStates.value = {}
    chapterLoadError.value = null
  }
}

function dimensionLabel(dimension: ContentTaxonomyDimension): string {
  return locale.value.startsWith('zh') ? dimension.nameZh : dimension.nameEn || dimension.nameZh
}

function termLabel(term: ContentTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.nameZh : term.nameEn || term.nameZh
}

function toggleTaxonomyTerm(dimension: ContentTaxonomyDimension, termId: string) {
  if (props.busy) return
  const selected = new Set(draft.taxonomyTermIds)
  if (selected.has(termId)) {
    selected.delete(termId)
  } else {
    if (dimension.selectionMode === 'SINGLE') {
      for (const sibling of dimension.terms) {
        selected.delete(sibling.id)
      }
    }
    selected.add(termId)
  }
  draft.taxonomyTermIds = [...selected]
}

async function ensureChapterLoaded(chapterId: string) {
  const currentState = chapterStates.value[chapterId]
  if (!chapterId || !currentState || currentState.loaded) return
  chapterLoadingId.value = chapterId
  chapterLoadError.value = null
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(props.detail.id, chapterId, {
      apiBase: config.public.apiBase as string | undefined
    })
    const latest = chapterStates.value[chapterId]
    if (!latest) return
    chapterStates.value = {
      ...chapterStates.value,
      [chapterId]: {
        originalTitle: loaded.title || latest.originalTitle,
        originalBodyHtml: loaded.bodyHtml,
        title: latest.title || loaded.title,
        bodyHtml: loaded.bodyHtml,
        loaded: true
      }
    }
  } catch (error) {
    if (selectedChapterId.value === chapterId) {
      chapterLoadError.value = resolveErrorMessage(error, t, `${EDITOR}.chapters.loadFailed`)
    }
  } finally {
    if (chapterLoadingId.value === chapterId) {
      chapterLoadingId.value = ''
    }
  }
}

function onSelectChapter(event: Event) {
  const nextId = valueFromEvent(event)
  if (!nextId || nextId === selectedChapterId.value) return
  selectedChapterId.value = nextId
  void ensureChapterLoaded(nextId)
}

function updateActiveChapterTitle(title: string) {
  const id = selectedChapterId.value
  const state = chapterStates.value[id]
  if (!id || !state) return
  chapterStates.value = { ...chapterStates.value, [id]: { ...state, title } }
}

function updateActiveChapterBody(bodyHtml: string) {
  const id = selectedChapterId.value
  const state = chapterStates.value[id]
  if (!id || !state) return
  chapterStates.value = { ...chapterStates.value, [id]: { ...state, bodyHtml } }
}

function isChapterDirty(chapterId: string): boolean {
  const state = chapterStates.value[chapterId]
  return Boolean(state?.loaded && (state.title.trim() !== state.originalTitle || state.bodyHtml !== state.originalBodyHtml))
}

function chapterOptionLabel(chapter: LiteratureChapterEntry, index: number): string {
  const state = chapterStates.value[chapter.id]
  const shownTitle = state?.title.trim() || chapter.title
  const base = `${t('admin.content.review.preview.literature.chapterNumber', { number: index + 1 })} · ${shownTitle}`
  return isChapterDirty(chapter.id) ? `${base} (${t(`${EDITOR}.chapters.modifiedBadge`)})` : base
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function addTags() {
  const additions = tagInput.value.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean)
  for (const tag of additions) {
    if (draft.tags.length >= MAX_TAGS) break
    if (!draft.tags.some(item => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) draft.tags.push(tag)
  }
  tagInput.value = ''
}

function save() {
  if (!canSave.value) return
  const replacementMap = new Map(draft.replacements.map(item => [item.oldAssetId, item.newAssetId]))
  const payload: ModeratorRevisionPayload = {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    coverAssetId: draft.coverAssetId,
    rating: draft.rating,
    visibility: draft.visibility,
    tags: [...draft.tags],
    attachments: [...draft.attachments],
    mediaReplacements: [...draft.replacements],
    note: draft.note.trim(),
    version: props.detail.version
  }

  if (currentTaxonomyFingerprint.value !== initialTaxonomyFingerprint.value) {
    const activeTermIds = new Set(taxonomyDimensions.value.flatMap(dim => dim.terms.map(term => term.id)))
    payload.taxonomyTermIds = draft.taxonomyTermIds.filter(id => activeTermIds.size === 0 || activeTermIds.has(id))
  }

  if (props.detail.type === 'GAME') {
    payload.gameMetadata = {
      developer: draft.gameDeveloper.trim() || null,
      engine: draft.gameEngine.trim() || null,
      releaseDate: draft.gameReleaseDate.trim() || null
    }
    if (currentGameLinksFingerprint.value !== initialGameLinksFingerprint.value) {
      payload.gameLinkPolicies = draft.gameLinks.map(link => ({
        linkId: link.linkId,
        downloadPolicy: link.downloadPolicy
      }))
    }
  } else if (props.detail.type === 'MUSIC') {
    payload.musicMetadata = {
      albumTitle: draft.musicAlbumTitle.trim() || null,
      albumArtist: draft.musicAlbumArtist.trim() || null,
      releaseDate: draft.musicReleaseDate.trim() || null
    }
  } else if (props.detail.type === 'GALLERY') {
    payload.galleryLayout = draft.galleryLayout
  } else if (props.detail.type === 'LITERATURE' && dirtyChapters.value.length > 0) {
    payload.chapters = dirtyChapters.value
  }

  if (currentDownloadsFingerprint.value !== initialDownloadsFingerprint.value) {
    payload.downloads = {
      resources: draft.downloadResources.map(item => ({
        assetId: replacementMap.get(item.assetId) ?? item.assetId,
        policy: item.policy
      })),
      ebookPolicy: draft.ebookPolicy
    }
  }

  emit('save', payload)
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="review-moderator-editor" class="moderator-editor">
    <!-- 左主栏：基本信息与品类规格 + 章节修订 + 正文/导读 + 资源下载权限控制 + 附件与媒体替换 -->
    <div class="moderator-editor__main">
      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-file-pen-line" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.info.heading`) }}</h3>
              <p>{{ t(`${EDITOR}.info.hint`) }}</p>
            </div>
          </div>
        </header>

        <div class="editor-card__fields">
          <div class="title-meta-grid">
            <md-outlined-text-field
              class="material-field" data-testid="review-editor-title" :label="t(`${EDITOR}.info.title`)" required :value="draft.title" :maxlength="200"
              @input="draft.title = valueFromEvent($event)"
            />
            <md-outlined-select
              class="material-field"
              data-testid="review-editor-rating"
              menu-positioning="fixed"
              :label="t(`${EDITOR}.info.rating`)"
              :supporting-text="t(`${EDITOR}.info.ratingHint`)"
              :value="draft.rating"
              :disabled="busy"
              @change="draft.rating = valueFromEvent($event) as ContentArticleDetail['rating']"
            >
              <md-select-option
                v-for="option in ratingOptions"
                :key="option.value"
                :value="option.value"
                :display-text="option.label"
              >
                <div slot="headline">{{ option.label }}</div>
              </md-select-option>
            </md-outlined-select>
            <md-outlined-select
              class="material-field"
              data-testid="review-editor-visibility"
              menu-positioning="fixed"
              :label="t(`${EDITOR}.info.visibility`)"
              :value="draft.visibility"
              :disabled="busy"
              @change="draft.visibility = valueFromEvent($event) as ContentArticleDetail['visibility']"
            >
              <md-select-option
                v-for="option in visibilityOptions"
                :key="option.value"
                :value="option.value"
                :display-text="option.label"
              >
                <div slot="headline">{{ option.label }}</div>
              </md-select-option>
            </md-outlined-select>
          </div>

          <md-outlined-text-field
            class="material-field" type="textarea" :label="t(`${EDITOR}.info.summary`)" :rows="3"
            :value="draft.summary" :maxlength="500" @input="draft.summary = valueFromEvent($event)"
          />

          <!-- 游戏专属规格修订字段 -->
          <div v-if="detail.type === 'GAME'" class="triple-metadata-grid" data-testid="review-editor-game-metadata">
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-developer"
              :label="t(`${EDITOR}.game.developer`)"
              :value="draft.gameDeveloper"
              :maxlength="200"
              @input="draft.gameDeveloper = valueFromEvent($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-engine"
              :label="t(`${EDITOR}.game.engine`)"
              :value="draft.gameEngine"
              :maxlength="100"
              @input="draft.gameEngine = valueFromEvent($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-release-date"
              :label="t(`${EDITOR}.game.releaseDate`)"
              placeholder="YYYY-MM-DD"
              :value="draft.gameReleaseDate"
              :error="gameDateInvalid || undefined"
              :error-text="gameDateInvalid ? t(`${EDITOR}.game.releaseDateInvalid`) : undefined"
              @input="draft.gameReleaseDate = valueFromEvent($event)"
            />
          </div>

          <!-- 音乐专属专辑元数据修订字段 -->
          <div v-else-if="detail.type === 'MUSIC'" class="triple-metadata-grid" data-testid="review-editor-music-metadata">
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-album"
              :label="t(`${EDITOR}.music.albumTitle`)"
              :value="draft.musicAlbumTitle"
              :maxlength="200"
              @input="draft.musicAlbumTitle = valueFromEvent($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-artist"
              :label="t(`${EDITOR}.music.albumArtist`)"
              :value="draft.musicAlbumArtist"
              :maxlength="200"
              @input="draft.musicAlbumArtist = valueFromEvent($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-release-date"
              :label="t(`${EDITOR}.music.releaseDate`)"
              placeholder="YYYY-MM-DD"
              :value="draft.musicReleaseDate"
              :error="musicDateInvalid || undefined"
              :error-text="musicDateInvalid ? t(`${EDITOR}.game.releaseDateInvalid`) : undefined"
              @input="draft.musicReleaseDate = valueFromEvent($event)"
            />
          </div>

          <!-- 图集专属排版方式修订字段 -->
          <div v-else-if="detail.type === 'GALLERY'" class="gallery-layout-row" data-testid="review-editor-gallery-metadata">
            <md-outlined-select
              class="material-field"
              data-testid="review-editor-gallery-layout"
              menu-positioning="fixed"
              :label="t(`${EDITOR}.gallery.layoutStyle`)"
              :value="draft.galleryLayout"
              :disabled="busy"
              @change="draft.galleryLayout = valueFromEvent($event) as GalleryLayoutStyle"
            >
              <md-select-option
                v-for="option in galleryLayoutOptions"
                :key="option.value"
                :value="option.value"
                :display-text="option.label"
              >
                <div slot="headline">{{ option.label }}</div>
              </md-select-option>
            </md-outlined-select>
          </div>

          <!-- 子分类维度选择（与前台创作器 TaxonomyPicker 规则同步） -->
          <div v-if="taxonomyDimensions.length" class="taxonomy-editor" data-testid="review-editor-taxonomy">
            <div v-for="dimension in taxonomyDimensions" :key="dimension.id" class="taxonomy-editor__dimension">
              <div class="taxonomy-editor__label">
                <span>{{ dimensionLabel(dimension) }}</span>
                <small>{{ t(`admin.taxonomy.${dimension.selectionMode === 'SINGLE' ? 'single' : 'multi'}`) }}</small>
              </div>
              <md-chip-set class="taxonomy-chip-set">
                <md-filter-chip
                  v-for="term in dimension.terms"
                  :key="term.id"
                  :data-testid="`review-editor-term-${term.id}`"
                  :label="termLabel(term)"
                  :selected="draft.taxonomyTermIds.includes(term.id) || undefined"
                  :disabled="busy || undefined"
                  @click.prevent="toggleTaxonomyTerm(dimension, term.id)"
                />
              </md-chip-set>
            </div>
          </div>

          <div class="moderator-editor__tags">
            <md-outlined-text-field
              class="material-field" :label="t(`${EDITOR}.info.tags`)" :value="tagInput" :maxlength="60"
              :supporting-text="t(`${EDITOR}.info.tagsHint`)" @input="tagInput = valueFromEvent($event)"
              @keydown.enter.prevent="addTags" @blur="addTags"
            />
            <md-chip-set v-if="draft.tags.length" class="tag-pill-list" :aria-label="t(`${EDITOR}.info.tagsLabel`)">
              <md-input-chip
                v-for="(tag, index) in draft.tags"
                :key="`${tag}-${index}`"
                :label="`#${tag}`"
                remove-only
                @remove="draft.tags.splice(index, 1)"
              />
            </md-chip-set>
          </div>
        </div>
      </section>

      <!-- 多章小说按章修订区块 -->
      <section v-if="detail.type === 'LITERATURE' && literatureChapters.length" class="editor-card" data-testid="review-editor-chapters">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-book-open-check" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.chapters.heading`) }}</h3>
              <p>{{ t(`${EDITOR}.chapters.hint`) }}</p>
            </div>
          </div>
          <span v-if="dirtyChapters.length" class="chapter-dirty-pill" data-testid="review-editor-dirty-chapters">
            {{ t(`${EDITOR}.chapters.dirtyCount`, { count: dirtyChapters.length }) }}
          </span>
        </header>

        <div class="editor-card__fields">
          <md-outlined-select
            class="material-field"
            data-testid="review-editor-chapter-select"
            menu-positioning="fixed"
            :label="t(`${EDITOR}.chapters.selectLabel`)"
            :value="selectedChapterId"
            :disabled="busy || Boolean(chapterLoadingId)"
            @change="onSelectChapter"
          >
            <md-select-option
              v-for="(chapter, index) in literatureChapters"
              :key="chapter.id"
              :value="chapter.id"
              :display-text="chapterOptionLabel(chapter, index)"
            >
              <div slot="headline">{{ chapterOptionLabel(chapter, index) }}</div>
            </md-select-option>
          </md-outlined-select>

          <p v-if="chapterLoadingId" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${EDITOR}.chapters.loading`) }}
          </p>
          <LoadErrorState
            v-else-if="chapterLoadError"
            compact
            :message="chapterLoadError"
            retry-test-id="review-editor-chapter-retry"
            @retry="ensureChapterLoaded(selectedChapterId)"
          />
          <template v-else-if="activeChapterState?.loaded">
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-chapter-title"
              :label="t(`${EDITOR}.chapters.chapterTitle`)"
              required
              :maxlength="200"
              :value="activeChapterState.title"
              @input="updateActiveChapterTitle(valueFromEvent($event))"
            />
            <ContentRichTextEditor
              :key="`mod-chapter-${selectedChapterId}`"
              hidden-content
              :model-value="activeChapterState.bodyHtml"
              :max-length="500000"
              test-id="admin-review-chapter-body"
              @update:model-value="updateActiveChapterBody"
            />
          </template>
        </div>
      </section>

      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-align-left" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.body.${detail.type === 'LITERATURE' ? 'literatureHeading' : 'heading'}`) }}</h3>
            </div>
          </div>
        </header>
        <ContentRichTextEditor v-model="draft.bodyHtml" hidden-content :max-length="500000" test-id="admin-review-body" />
      </section>

      <!-- 资源下载权限与附加下载文件管理（同步前台投稿下载设置能力） -->
      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-download" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.downloads.heading`) }}</h3>
              <p>{{ t(`${EDITOR}.downloads.hint`) }}</p>
            </div>
          </div>
        </header>
        <ReviewDownloadEditor
          :article-type="detail.type"
          :resources="draft.downloadResources"
          :ebook-policy="draft.ebookPolicy"
          :game-links="draft.gameLinks"
          :disabled="busy"
          @update:resources="draft.downloadResources = $event"
          @update:ebook-policy="draft.ebookPolicy = $event"
          @update:game-links="draft.gameLinks = $event"
        />
      </section>

      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-paperclip" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.media.heading`) }}</h3>
              <p>{{ t(`${EDITOR}.media.hint`) }}</p>
            </div>
          </div>
        </header>
        <ReviewMediaEditor
          :media="detail.media" :attachments="draft.attachments" :replacements="draft.replacements" :disabled="busy"
          @update:attachments="draft.attachments = $event" @update:replacements="draft.replacements = $event"
        />
      </section>
    </div>

    <!-- 右侧栏：封面选择（与预览态右侧封面比例及位置呼应）+ 修订说明与提交卡片 -->
    <aside class="moderator-editor__aside">
      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-image" class="size-4" /></span>
            <div>
              <h3>{{ t(`${EDITOR}.cover.heading`) }}</h3>
              <p v-if="imageOptions.length">{{ t(`${EDITOR}.cover.candidateCount`, { count: imageOptions.length }) }}</p>
            </div>
          </div>
          <label :class="['cover-clear-pill', { 'cover-clear-pill--active': draft.coverAssetId === null }]">
            <md-radio class="sr-only" name="review-cover" value="none" :checked="draft.coverAssetId === null" @change="draft.coverAssetId = null" />
            <UIcon :name="draft.coverAssetId === null ? 'i-lucide-check-circle-2' : 'i-lucide-circle-off'" class="size-3.5" />
            <span>{{ t(`${EDITOR}.cover.none`) }}</span>
          </label>
        </header>

        <div
          :class="[
            'moderator-editor__cover-preview',
            {
              'moderator-editor__cover-preview--square': detail.type === 'MUSIC',
              'moderator-editor__cover-preview--book': detail.type === 'LITERATURE'
            }
          ]"
        >
          <img v-if="selectedCoverUrl" decoding="async" :src="selectedCoverUrl" :alt="t(`${EDITOR}.cover.selectedAlt`)">
          <span v-else><UIcon name="i-lucide-image-off" class="size-6" />{{ t(`${EDITOR}.cover.empty`) }}</span>
        </div>

        <div v-if="imageOptions.length" class="cover-option-grid" role="radiogroup" :aria-label="t(`${EDITOR}.cover.groupLabel`)">
          <label
            v-for="(media, index) in imageOptions"
            :key="media.id"
            :class="['cover-option-card', { 'cover-option-card--selected': draft.coverAssetId === media.id }]"
          >
            <md-radio class="sr-only" name="review-cover" :value="media.id" :checked="draft.coverAssetId === media.id" @change="draft.coverAssetId = media.id" />
            <div class="cover-option-card__thumb">
              <img :loading="index < 6 ? 'eager' : 'lazy'" decoding="async" :src="media.previewUrl" alt="">
              <span v-if="draft.coverAssetId === media.id" class="cover-option-card__check">
                <UIcon name="i-lucide-check" class="size-3.5" />
              </span>
            </div>
            <span class="cover-option-card__name">{{ media.originalFilename || t(`${EDITOR}.cover.imageFallback`, { id: media.id }) }}</span>
          </label>
        </div>
        <p v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${EDITOR}.cover.noImages`) }}</p>
      </section>

      <section class="editor-card moderator-editor__submit-card">
        <div class="moderator-editor__context">
          <div>
            <span>{{ t('admin.content.review.inspector.basics.type') }}</span>
            <strong>{{ t(`creator.types.${detail.type}.label`) }}</strong>
          </div>
          <div>
            <span>{{ t('admin.content.review.inspector.author.eyebrow') }}</span>
            <strong class="truncate">{{ authorName }}</strong>
          </div>
        </div>

        <md-outlined-text-field
          class="material-field" data-testid="review-editor-note" type="textarea" :label="t(`${EDITOR}.note`)" required :rows="4"
          :value="draft.note" :maxlength="1000" :supporting-text="t(`${EDITOR}.noteHint`)" @input="draft.note = valueFromEvent($event)"
        />
        <div class="moderator-editor__actions">
          <md-outlined-button :disabled="busy" @click="emit('cancel')">{{ t(`${EDITOR}.cancel`) }}</md-outlined-button>
          <md-filled-button data-testid="review-editor-save" :disabled="!canSave" @click="save">
            <UIcon slot="icon" name="i-lucide-save" />{{ t(`${EDITOR}.save`) }}
          </md-filled-button>
        </div>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.moderator-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 368px;
  gap: 20px;
  align-items: start;
}

.moderator-editor__main {
  display: grid;
  min-width: 0;
  gap: 16px;
}

.moderator-editor__aside {
  position: sticky;
  top: 16px;
  display: grid;
  min-width: 0;
  gap: 16px;
}

.editor-card {
  display: grid;
  gap: 16px;
  padding: 20px 22px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.editor-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.editor-card__badge {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.editor-card__header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.editor-card__header p {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
}

.editor-card__fields {
  display: grid;
  gap: 16px;
}

.title-meta-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 200px 168px;
  gap: 12px;
  align-items: start;
}

.triple-metadata-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.gallery-layout-row {
  max-width: 280px;
}

.taxonomy-editor {
  display: grid;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.taxonomy-editor__dimension {
  display: grid;
  gap: 8px;
}

.taxonomy-editor__label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.taxonomy-editor__label small {
  border-radius: 9999px;
  padding: 1px 7px;
  font-size: 11px;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-high);
}

.taxonomy-chip-set {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-filter-chip-container-height: 30px;
  --md-filter-chip-container-shape: 9999px;
  --md-filter-chip-label-text-size: 12px;
}

.chapter-dirty-pill {
  border-radius: 9999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.material-field {
  width: 100%;
  min-width: 0;
}

.moderator-editor__tags {
  display: grid;
  gap: 10px;
}

.tag-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-input-chip-container-height: 30px;
  --md-input-chip-container-shape: 9999px;
  --md-input-chip-label-text-size: 12.5px;
}

.cover-clear-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 9999px;
  border: 1px solid var(--md-sys-color-outline-variant);
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-low);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.cover-clear-pill--active {
  border-color: var(--md-sys-color-primary);
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

.moderator-editor__cover-preview {
  display: grid;
  aspect-ratio: 16/9;
  place-items: center;
  overflow: hidden;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent);
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container);
  font-size: 12.5px;
}

.moderator-editor__cover-preview--square {
  aspect-ratio: 1;
  max-width: 180px;
}

.moderator-editor__cover-preview--book {
  aspect-ratio: 3/4;
  max-width: 160px;
}

.moderator-editor__cover-preview > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.moderator-editor__cover-preview > span {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 6px;
}

.cover-option-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  max-height: 248px;
  overflow-y: auto;
  padding: 2px;
}

.cover-option-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
  padding: 6px;
  border-radius: 12px;
  border: 1.5px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 75%, transparent);
  background: var(--md-sys-color-surface-container-low);
  text-align: left;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.cover-option-card:hover {
  background: var(--md-sys-color-surface-container);
}

.cover-option-card--selected {
  border-color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 8%, var(--md-sys-color-surface-container-lowest));
}

.cover-option-card__thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16/10;
  overflow: hidden;
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-high);
}

.cover-option-card__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-option-card__check {
  position: absolute;
  top: 5px;
  right: 5px;
  display: inline-flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--md-sys-color-on-primary);
  background: var(--md-sys-color-primary);
  box-shadow: 0 2px 6px rgba(0, 0, 0, .2);
}

.cover-option-card__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
}

.moderator-editor__context {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.moderator-editor__context > div {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-low);
}

.moderator-editor__context span {
  font-size: 11px;
  color: var(--md-sys-color-on-surface-variant);
}

.moderator-editor__context strong {
  font-size: 12.5px;
  font-weight: 700;
}

.moderator-editor__submit-card {
  gap: 14px;
}

.moderator-editor__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 1100px) {
  .moderator-editor {
    grid-template-columns: minmax(0, 1fr);
  }
  .moderator-editor__aside {
    position: static;
  }
}

@media (max-width: 780px) {
  .title-meta-grid,
  .triple-metadata-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .editor-card {
    padding: 16px;
  }
}
</style>
