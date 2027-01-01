<script setup lang="ts">
/**
 * 审核员线上内容与待审修订稿原位修订工作区（单一真源结构化架构 + 右侧 Inspector 属性栏）：
 * - 左主栏聚焦内容与主媒体编排：作品标题（全宽）、作品简介、品类题头元数据、五类结构化主媒体面板（全槽位支持本地上传 + 媒体库选取）、富文本正文与独立附加下载；
 * - 右侧栏（`ModeratorInspectorAside`）按主流 CMS Inspector 范式统一收口：修订说明与实时改动摘要、作品封面（16:9 舞台 + 媒体库/上传/移除）、公开范围与内容分级、层次化作品分类与标签；
 * - 根部托管单一共享 `<MediaAssetLibraryDialog>` 实例，绑定 `GET /api/v1/admin/content/{id}/media` 提供「原作者作品素材 / 我的工作媒体库」双域安全选取。
 */
import { computed, defineAsyncComponent, provide, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModeratorExtraDownloadsEditor, { type ModeratorExtraDownloadItem } from './editor/ModeratorExtraDownloadsEditor.vue'
import ModeratorInspectorAside from './editor/ModeratorInspectorAside.vue'
import {
  MODERATOR_MEDIA_PICKER_KEY,
  useModeratorMediaLibrary
} from '../../../composables/admin/useModeratorMediaLibrary'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import {
  fetchReviewChapter,
  type fetchReviewMediaLibrary,
  type ModeratorChapterRevisionPayload,
  type ModeratorGalleryImagePayload,
  type ModeratorGameMediaPayload,
  type ModeratorGameReleasePayload,
  type ModeratorMusicTrackPayload,
  type ModeratorRevisionPayload,
  type ModeratorVideoEpisodePayload
} from '../../../features/content/api/review'
import {
  fetchContentTaxonomy,
  type ContentTaxonomyTerm
} from '../../../features/content/api/taxonomy'
import { siteImageSrc } from '../../../features/content/editor/richTextImage'
import type { ContentArticleDetail, LiteratureChapterEntry } from '../../../features/content/model/article'
import type { DownloadPolicy } from '../../../features/content/model/downloadSettings'
import type { GalleryImageDraft } from '../../../features/content/model/galleryDraft'
import { gameDraftKey, type GameReleaseDraft, type GameShowcaseMediaDraft } from '../../../features/content/model/gameDraft'
import type { MusicTrackDraft } from '../../../features/content/model/musicDraft'
import {
  reviewedArticle,
  type ContentReviewDetail
} from '../../../features/content/model/review'
import type { VideoEpisodeDraft } from '../../../features/content/model/videoDraft'
import { ApiError } from '../../../services/http'
import { resolveErrorMessage } from '../../../utils/errorMessage'
import { textOf } from '../../../utils/controlValue'

const ContentRichTextEditor = defineAsyncComponent(() => import('../../content/editor/ContentRichTextEditor.vue'))
const MediaAssetLibraryDialog = defineAsyncComponent(() => import('../../content/editor/MediaAssetLibraryDialog.vue'))
const ModeratorGalleryEditor = defineAsyncComponent(() => import('./editor/ModeratorGalleryEditor.vue'))
const ModeratorGameEditor = defineAsyncComponent(() => import('./editor/ModeratorGameEditor.vue'))
const ModeratorMusicEditor = defineAsyncComponent(() => import('./editor/ModeratorMusicEditor.vue'))
const ModeratorVideoEditor = defineAsyncComponent(() => import('./editor/ModeratorVideoEditor.vue'))

interface ChapterEditState {
  originalTitle: string
  originalBodyHtml: string
  title: string
  bodyHtml: string
  loaded: boolean
}

type GalleryLayoutStyle = 'MASONRY' | 'GRID' | 'SLIDESHOW'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const LANGUAGE_TAG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/
const EDITOR = 'admin.content.review.moderatorEditor'

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  busy?: boolean
  fetchChapter?: typeof fetchReviewChapter
  fetchTaxonomy?: typeof fetchContentTaxonomy
  fetchMediaLibrary?: typeof fetchReviewMediaLibrary
}>(), {
  busy: false,
  fetchChapter: undefined,
  fetchTaxonomy: undefined,
  fetchMediaLibrary: undefined
})

const emit = defineEmits<{
  cancel: []
  save: [payload: ModeratorRevisionPayload]
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const inspectorRef = ref<InstanceType<typeof ModeratorInspectorAside> | null>(null)

const draft = reactive({
  title: '',
  summary: '',
  bodyHtml: '',
  coverAssetId: null as string | null,
  rating: 'GENERAL' as ContentArticleDetail['rating'],
  visibility: 'PUBLIC' as ContentArticleDetail['visibility'],
  tags: [] as string[],
  taxonomyTermIds: [] as string[],
  videoEpisodes: [] as VideoEpisodeDraft[],
  musicTracks: [] as MusicTrackDraft[],
  galleryImages: [] as GalleryImageDraft[],
  gameReleases: [] as GameReleaseDraft[],
  gameShowcaseMedia: [] as GameShowcaseMediaDraft[],
  extraDownloads: [] as ModeratorExtraDownloadItem[],
  downloadPolicies: {} as Record<string, DownloadPolicy>,
  ebookPolicy: 'ALLOW' as DownloadPolicy,
  gameDeveloper: '',
  gameEngine: '',
  gameReleaseDate: '',
  musicAlbumTitle: '',
  musicAlbumArtist: '',
  musicReleaseDate: '',
  galleryLayout: 'MASONRY' as GalleryLayoutStyle,
  note: ''
})

/** 素材显示文件名与图片预览地址注册表（初始化自 detail.media，并在审核员上传或从媒体库选取后即时追加） */
const assetNames = ref<Record<string, string>>({})
const assetPreviewUrls = ref<Record<string, string>>({})

/** 初始快照指纹：仅当对应子域发生实际变更时才向后端提交增量字段 */
const initialTaxonomyFingerprint = ref('')
const initialDownloadsFingerprint = ref('')
const initialVideoFingerprint = ref('')
const initialMusicFingerprint = ref('')
const initialGalleryFingerprint = ref('')
const initialGameReleasesFingerprint = ref('')
const initialGameMediaFingerprint = ref('')
const taxonomyTerms = ref<ContentTaxonomyTerm[]>([])

/** 多章小说按需加载、脏章节追踪与单章违规移除状态 */
const selectedChapterId = ref('')
const chapterLoadingId = ref('')
const chapterLoadError = ref<string | null>(null)
const chapterStates = ref<Record<string, ChapterEditState>>({})
const removedChapterKeys = ref<Set<string>>(new Set())
const chapterScope = useRequestScope(() => `${props.detail.id}:${props.detail.version}`)
const taxonomyScope = useRequestScope(() => props.detail.type)
let resetEpoch = 0

const editingPendingRevision = computed(() => props.detail.pending === 'REVISION' && props.detail.proposed !== null)
const editableSource = computed<ContentArticleDetail>(() => reviewedArticle(props.detail))
const authorName = computed(() => props.detail.author.nickname || props.detail.author.username)

function onAssetRegistered(uploaded: { assetId: string, filename: string, previewUrl?: string }) {
  assetNames.value = { ...assetNames.value, [uploaded.assetId]: uploaded.filename }
  if (uploaded.previewUrl) {
    assetPreviewUrls.value = { ...assetPreviewUrls.value, [uploaded.assetId]: uploaded.previewUrl }
  } else if (/\.(?:jpe?g|png|gif|webp|avif)$/i.test(uploaded.filename)) {
    assetPreviewUrls.value = { ...assetPreviewUrls.value, [uploaded.assetId]: siteImageSrc(uploaded.assetId) }
  }
}

const mediaLibrary = useModeratorMediaLibrary({
  articleId: () => props.detail.id,
  authorName: () => authorName.value,
  onAssetPicked: onAssetRegistered,
  fetchLibrary: props.fetchMediaLibrary
})
provide(MODERATOR_MEDIA_PICKER_KEY, mediaLibrary.picker)

function chapterEditKey(chapter: LiteratureChapterEntry, index: number): string {
  return chapter.id ? chapter.id : `pos-${index}`
}

interface EditableChapterItem {
  key: string
  chapter: LiteratureChapterEntry
  index: number
}

const literatureChapterItems = computed<EditableChapterItem[]>(() => (
  editableSource.value.content.kind === 'LITERATURE'
    ? editableSource.value.content.chapters.map((chapter, index) => ({
        key: chapterEditKey(chapter, index),
        chapter,
        index
      }))
    : []
))

const activeChapterItem = computed<EditableChapterItem | null>(() => (
  literatureChapterItems.value.find(item => item.key === selectedChapterId.value) ?? null
))
const activeChapterState = computed(() => (
  selectedChapterId.value ? chapterStates.value[selectedChapterId.value] ?? null : null
))
const remainingChapterCount = computed(() => literatureChapterItems.value.length - removedChapterKeys.value.size)
const isActiveChapterRemoved = computed(() => Boolean(selectedChapterId.value && removedChapterKeys.value.has(selectedChapterId.value)))

const dirtyChapters = computed<ModeratorChapterRevisionPayload[]>(() => {
  const result: ModeratorChapterRevisionPayload[] = []
  for (const item of literatureChapterItems.value) {
    if (removedChapterKeys.value.has(item.key)) continue
    const state = chapterStates.value[item.key]
    if (!state || !state.loaded) continue
    const trimmedTitle = state.title.trim()
    if (trimmedTitle !== state.originalTitle || state.bodyHtml !== state.originalBodyHtml) {
      result.push(item.chapter.id
        ? { chapterId: item.chapter.id, title: trimmedTitle, bodyHtml: state.bodyHtml }
        : { position: item.index, title: trimmedTitle, bodyHtml: state.bodyHtml })
    }
  }
  return result
})

const removedChapterIds = computed<string[]>(() => (
  literatureChapterItems.value
    .filter(item => Boolean(item.chapter.id) && removedChapterKeys.value.has(item.key))
    .map(item => item.chapter.id)
))

const removedChapterPositions = computed<number[]>(() => (
  literatureChapterItems.value
    .filter(item => !item.chapter.id && removedChapterKeys.value.has(item.key))
    .map(item => item.index)
))

/** 按当前草稿结构收集全部主媒体资产 ID（保持固定确定性顺序，用于汇总 `downloads.resources` 与防重复过滤） */
const activePrimaryAssetIds = computed<string[]>(() => {
  const ordered = new Set<string>()
  const push = (id: string | null | undefined) => {
    const trimmed = id?.trim()
    if (trimmed) ordered.add(trimmed)
  }
  push(draft.coverAssetId)
  switch (props.detail.type) {
    case 'VIDEO':
      for (const ep of draft.videoEpisodes) {
        push(ep.videoAssetId)
        push(ep.posterAssetId)
        for (const sub of ep.subtitles) push(sub.assetId)
      }
      break
    case 'MUSIC':
      for (const tr of draft.musicTracks) {
        push(tr.audioAssetId)
        push(tr.coverAssetId)
        for (const lyr of tr.lyrics) push(lyr.sourceAssetId)
      }
      break
    case 'GALLERY':
      for (const img of draft.galleryImages) push(img.assetId)
      break
    case 'GAME':
      for (const rel of draft.gameReleases) {
        for (const pkg of rel.packages) push(pkg.assetId)
      }
      break
    case 'LITERATURE':
      break
  }
  return [...ordered]
})

const serializedDownloadResources = computed<Array<{ assetId: string, policy: DownloadPolicy }>>(() => {
  const merged = new Map<string, DownloadPolicy>()
  for (const assetId of activePrimaryAssetIds.value) {
    merged.set(assetId, draft.downloadPolicies[assetId] ?? 'ALLOW')
  }
  for (const extra of draft.extraDownloads) {
    if (!merged.has(extra.assetId)) {
      merged.set(extra.assetId, extra.policy)
    }
  }
  return [...merged.entries()].map(([assetId, policy]) => ({ assetId, policy }))
})

const serializedVideoEpisodes = computed<ModeratorVideoEpisodePayload[]>(() =>
  draft.videoEpisodes.map((ep, position) => ({
    ...(ep.episodeId ? { episodeId: ep.episodeId } : {}),
    title: ep.title.trim(),
    position,
    videoAssetId: ep.videoAssetId.trim(),
    posterAssetId: ep.posterAssetId.trim() || null,
    subtitles: ep.subtitles.map((sub, subPos) => ({
      ...(sub.subtitleId ? { subtitleId: sub.subtitleId } : {}),
      assetId: sub.assetId.trim(),
      languageTag: sub.languageTag.trim(),
      label: sub.label.trim(),
      format: sub.format,
      defaultSubtitle: sub.defaultSubtitle,
      position: subPos
    }))
  }))
)

const serializedMusicTracks = computed<ModeratorMusicTrackPayload[]>(() => {
  const usedByDisc = new Map<number, Set<number>>()
  const nextSeqByDisc = new Map<number, number>()
  return draft.musicTracks.map((tr, position) => {
    const discNumber = Math.max(1, Math.trunc(Number(tr.discNumber) || 1))
    let used = usedByDisc.get(discNumber)
    if (!used) {
      used = new Set()
      usedByDisc.set(discNumber, used)
    }
    const candidate = Math.trunc(Number(tr.trackNumber) || 0)
    let trackNumber: number
    if (candidate >= 1 && !used.has(candidate)) {
      trackNumber = candidate
    } else {
      let seq = nextSeqByDisc.get(discNumber) ?? 1
      while (used.has(seq)) seq += 1
      trackNumber = seq
      nextSeqByDisc.set(discNumber, seq + 1)
    }
    used.add(trackNumber)
    return {
      ...(tr.trackId ? { trackId: tr.trackId } : {}),
      title: tr.title.trim(),
      artist: tr.artist.trim(),
      discNumber,
      trackNumber,
      position,
      audioAssetId: tr.audioAssetId.trim(),
      coverAssetId: tr.coverAssetId.trim() || null,
      lyrics: tr.lyrics
        .filter(lyr => Boolean(lyr.sourceAssetId.trim() || lyr.contentText.trim()))
        .map(lyr => ({
          ...(lyr.lyricsId ? { lyricsId: lyr.lyricsId } : {}),
          languageTag: lyr.languageTag.trim() || 'und',
          format: lyr.format,
          contentText: lyr.contentText,
          sourceAssetId: lyr.sourceAssetId.trim() || null,
          offsetMs: lyr.format === 'LRC' ? lyr.offsetMs : 0,
          defaultLyrics: lyr.defaultLyrics
        }))
    }
  })
})

const serializedGalleryImages = computed<ModeratorGalleryImagePayload[]>(() =>
  draft.galleryImages.map((img, position) => ({
    ...(img.imageId ? { imageId: img.imageId } : {}),
    imageAssetId: img.assetId.trim(),
    position,
    title: img.title.trim(),
    caption: img.caption.trim(),
    altText: img.altText.trim()
  }))
)

const serializedGameReleases = computed<ModeratorGameReleasePayload[]>(() =>
  draft.gameReleases.map((rel, position) => ({
    ...(rel.releaseId ? { releaseId: rel.releaseId } : {}),
    versionName: rel.versionName.trim(),
    releaseDate: rel.releaseDate.trim() || null,
    notes: rel.notes.trim(),
    position,
    packages: rel.packages.map((pkg, pkgPos) => ({
      ...(pkg.packageId ? { packageId: pkg.packageId } : {}),
      assetId: pkg.assetId.trim(),
      label: pkg.label.trim(),
      platform: pkg.platform,
      architecture: pkg.architecture,
      position: pkgPos
    })),
    links: rel.links.map((link, linkPos) => ({
      ...(link.linkId ? { linkId: link.linkId } : {}),
      label: link.label.trim(),
      url: link.url.trim(),
      extractionCode: link.extractionCode.trim(),
      platform: link.platform,
      position: linkPos,
      downloadPolicy: link.downloadPolicy ?? 'ALLOW'
    }))
  }))
)

const serializedGameMedia = computed<ModeratorGameMediaPayload[]>(() =>
  draft.gameShowcaseMedia.map((item, position) => ({
    assetId: item.assetId.trim(),
    position,
    label: item.label.trim()
  }))
)

const hasInvalidChapter = computed(() => dirtyChapters.value.some(item => !item.title))
const gameDateInvalid = computed(() => (
  props.detail.type === 'GAME'
  && (
    (Boolean(draft.gameReleaseDate.trim()) && !ISO_DATE_PATTERN.test(draft.gameReleaseDate.trim()))
    || draft.gameReleases.some(rel => Boolean(rel.releaseDate.trim()) && !ISO_DATE_PATTERN.test(rel.releaseDate.trim()))
  )
))
const musicDateInvalid = computed(() => (
  props.detail.type === 'MUSIC'
  && Boolean(draft.musicReleaseDate.trim())
  && !ISO_DATE_PATTERN.test(draft.musicReleaseDate.trim())
))

const structuredMediaInvalid = computed(() => {
  switch (props.detail.type) {
    case 'VIDEO':
      return draft.videoEpisodes.length === 0 || draft.videoEpisodes.some(ep =>
        !ep.title.trim()
        || !ep.videoAssetId.trim()
        || ep.subtitles.some(sub => !sub.assetId.trim() || !LANGUAGE_TAG_PATTERN.test(sub.languageTag.trim()))
      )
    case 'MUSIC':
      return draft.musicTracks.length === 0 || draft.musicTracks.some(tr => !tr.title.trim() || !tr.audioAssetId.trim())
    case 'GALLERY':
      return draft.galleryImages.length === 0
        || /<img\b/i.test(draft.bodyHtml)
        || draft.galleryImages.some(img => !img.assetId.trim())
    case 'GAME': {
      const totalRes = draft.gameReleases.reduce((sum, rel) => sum + rel.packages.length + rel.links.length, 0)
      if (totalRes === 0) return true
      return draft.gameReleases.some(rel =>
        rel.packages.some(pkg => !pkg.assetId.trim())
        || rel.links.some(link => !link.label.trim() || !link.url.trim())
      )
    }
    default:
      return false
  }
})

const currentTaxonomyFingerprint = computed(() => [...draft.taxonomyTermIds].sort().join(','))
const currentDownloadsFingerprint = computed(() => JSON.stringify({
  ebookPolicy: draft.ebookPolicy,
  resources: serializedDownloadResources.value.map(item => `${item.assetId}:${item.policy}`)
}))
const currentVideoFingerprint = computed(() => JSON.stringify(serializedVideoEpisodes.value))
const currentMusicFingerprint = computed(() => JSON.stringify(serializedMusicTracks.value))
const currentGalleryFingerprint = computed(() => JSON.stringify(serializedGalleryImages.value))
const currentGameReleasesFingerprint = computed(() => JSON.stringify(serializedGameReleases.value))
const currentGameMediaFingerprint = computed(() => JSON.stringify(serializedGameMedia.value))

const selectedCoverUrl = computed(() => {
  if (!draft.coverAssetId) return null
  return assetPreviewUrls.value[draft.coverAssetId]
    ?? (editableSource.value.cover?.id === draft.coverAssetId ? editableSource.value.cover.url : null)
    ?? siteImageSrc(draft.coverAssetId)
})
const selectedCoverFilename = computed(() => (
  draft.coverAssetId ? (assetNames.value[draft.coverAssetId] ?? `#${draft.coverAssetId}`) : null
))

const changedFields = computed<string[]>(() => {
  const source = editableSource.value
  const fields: string[] = []
  if (draft.title.trim() !== source.title) fields.push('title')
  if (draft.summary.trim() !== source.summary) fields.push('summary')
  if (draft.bodyHtml !== source.bodyHtml) fields.push('body')
  if ((draft.coverAssetId ?? null) !== (source.cover?.id ?? null)) fields.push('cover')
  const layoutChanged = props.detail.type === 'GALLERY'
    && source.content.kind === 'GALLERY'
    && draft.galleryLayout !== source.content.layoutStyle
  if (draft.visibility !== source.visibility || draft.rating !== source.rating || layoutChanged) {
    fields.push('publishing')
  }
  if (currentTaxonomyFingerprint.value !== initialTaxonomyFingerprint.value) fields.push('taxonomy')
  if (draft.tags.join('\u0000') !== source.tags.join('\u0000')) fields.push('tags')

  let mediaChanged = false
  if (props.detail.type === 'VIDEO') {
    mediaChanged = currentVideoFingerprint.value !== initialVideoFingerprint.value
  } else if (props.detail.type === 'MUSIC' && source.content.kind === 'MUSIC') {
    mediaChanged = currentMusicFingerprint.value !== initialMusicFingerprint.value
      || draft.musicAlbumTitle.trim() !== source.content.albumTitle
      || draft.musicAlbumArtist.trim() !== source.content.albumArtist
      || draft.musicReleaseDate.trim() !== (source.content.releaseDate ?? '')
  } else if (props.detail.type === 'GALLERY') {
    mediaChanged = currentGalleryFingerprint.value !== initialGalleryFingerprint.value
  } else if (props.detail.type === 'GAME' && source.content.kind === 'GAME') {
    mediaChanged = currentGameReleasesFingerprint.value !== initialGameReleasesFingerprint.value
      || currentGameMediaFingerprint.value !== initialGameMediaFingerprint.value
      || draft.gameDeveloper.trim() !== source.content.developer
      || draft.gameEngine.trim() !== source.content.engine
      || draft.gameReleaseDate.trim() !== (source.content.releaseDate ?? '')
  }
  if (mediaChanged) fields.push('media')
  if (dirtyChapters.value.length > 0 || removedChapterKeys.value.size > 0) fields.push('chapters')
  if (currentDownloadsFingerprint.value !== initialDownloadsFingerprint.value) fields.push('downloads')
  return fields
})

const saveBlockReason = computed<string>(() => {
  if (!draft.title.trim()) return t(`${EDITOR}.inspector.blockReasons.missingTitle`)
  if (hasInvalidChapter.value) return t(`${EDITOR}.inspector.blockReasons.invalidChapter`)
  if (gameDateInvalid.value || musicDateInvalid.value) return t(`${EDITOR}.inspector.blockReasons.invalidDate`)
  if (structuredMediaInvalid.value) return t(`${EDITOR}.inspector.blockReasons.invalidMedia`)
  if (chapterLoadingId.value) return t(`${EDITOR}.inspector.blockReasons.loadingChapter`)
  if (!draft.note.trim()) return t(`${EDITOR}.inspector.blockReasons.missingNote`)
  return ''
})

const canSave = computed(() => (
  Boolean(draft.title.trim() && draft.note.trim())
  && !hasInvalidChapter.value
  && !gameDateInvalid.value
  && !musicDateInvalid.value
  && !structuredMediaInvalid.value
  && !chapterLoadingId.value
  && !props.busy
))

const status = computed(() => ({
  canSave: canSave.value,
  changedCount: changedFields.value.length,
  missingNote: !draft.note.trim(),
  blockReason: saveBlockReason.value
}))

watch(() => [props.detail.id, props.detail.version], reset, { immediate: true })
watch(() => props.detail.type, loadTaxonomyCatalog, { immediate: true })

function setSinglePolicy(assetId: string, policy: DownloadPolicy) {
  if (!assetId) return
  draft.downloadPolicies = { ...draft.downloadPolicies, [assetId]: policy }
}

function setBatchPolicies(assetIds: string[], policy: DownloadPolicy) {
  const next = { ...draft.downloadPolicies }
  for (const id of assetIds) {
    if (id) next[id] = policy
  }
  draft.downloadPolicies = next
}

async function loadTaxonomyCatalog() {
  const expectedType = props.detail.type
  const loader = props.fetchTaxonomy ?? (import.meta.client ? fetchContentTaxonomy : null)
  if (!loader) {
    taxonomyTerms.value = []
    return
  }
  const request = taxonomyScope.begin(true)
  try {
    const catalog = await loader({
      type: expectedType,
      activeOnly: true,
      apiBase: config.public.apiBase as string | undefined,
      signal: request.signal
    })
    if (!request.current() || props.detail.type !== expectedType) return
    taxonomyTerms.value = (catalog.terms ?? []).filter(term => term.articleType === expectedType && term.active)
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (request.current()) taxonomyTerms.value = []
  } finally {
    request.finish()
  }
}

function reset() {
  resetEpoch += 1
  chapterLoadingId.value = ''
  removedChapterKeys.value = new Set()
  const current = editableSource.value

  const names: Record<string, string> = {}
  const previews: Record<string, string> = {}
  for (const item of props.detail.media) {
    names[item.id] = item.originalFilename || item.caption || `#${item.id}`
    if (item.previewUrl) previews[item.id] = item.previewUrl
  }
  for (const res of current.downloads?.resources ?? []) {
    if (res.filename && !names[res.assetId]) names[res.assetId] = res.filename
  }
  if (current.cover?.id && current.cover.url) {
    previews[current.cover.id] = current.cover.url
  }

  draft.title = current.title
  draft.summary = current.summary
  draft.bodyHtml = current.bodyHtml
  draft.coverAssetId = current.cover?.id ?? null
  draft.rating = current.rating
  draft.visibility = current.visibility
  draft.tags = [...current.tags]
  draft.taxonomyTermIds = current.taxonomy.map(item => item.termId)
  draft.ebookPolicy = current.downloads?.ebookPolicy ?? 'ALLOW'
  draft.gameDeveloper = current.content.kind === 'GAME' ? current.content.developer : ''
  draft.gameEngine = current.content.kind === 'GAME' ? current.content.engine : ''
  draft.gameReleaseDate = current.content.kind === 'GAME' ? (current.content.releaseDate ?? '') : ''
  draft.musicAlbumTitle = current.content.kind === 'MUSIC' ? current.content.albumTitle : ''
  draft.musicAlbumArtist = current.content.kind === 'MUSIC' ? current.content.albumArtist : ''
  draft.musicReleaseDate = current.content.kind === 'MUSIC' ? (current.content.releaseDate ?? '') : ''
  draft.galleryLayout = current.content.kind === 'GALLERY' ? (current.content.layoutStyle || 'MASONRY') : 'MASONRY'
  draft.note = ''

  if (current.content.kind === 'VIDEO') {
    draft.videoEpisodes = current.content.episodes.map((ep) => {
      if (ep.title && !names[ep.source.id]) names[ep.source.id] = ep.title
      if (ep.poster?.url) previews[ep.poster.id] = ep.poster.url
      return {
        ...(ep.id ? { episodeId: ep.id } : {}),
        title: ep.title,
        videoAssetId: ep.source.id,
        posterAssetId: ep.poster?.id ?? '',
        subtitles: ep.subtitles.map((sub) => {
          if (sub.label && !names[sub.source.id]) names[sub.source.id] = sub.label
          return {
            ...(sub.id ? { subtitleId: sub.id } : {}),
            assetId: sub.source.id,
            languageTag: sub.languageTag,
            label: sub.label,
            format: sub.format,
            defaultSubtitle: sub.defaultSubtitle
          }
        })
      }
    })
  } else {
    draft.videoEpisodes = []
  }

  if (current.content.kind === 'MUSIC') {
    draft.musicTracks = current.content.tracks.map((tr) => {
      if (tr.title && !names[tr.source.id]) names[tr.source.id] = tr.title
      if (tr.cover?.url) previews[tr.cover.id] = tr.cover.url
      return {
        ...(tr.id ? { trackId: tr.id } : {}),
        title: tr.title,
        artist: tr.artist,
        discNumber: tr.discNumber,
        trackNumber: tr.trackNumber,
        audioAssetId: tr.source.id,
        coverAssetId: tr.cover?.id ?? '',
        lyrics: tr.lyrics.map(lyr => ({
          ...(lyr.id ? { lyricsId: lyr.id } : {}),
          languageTag: lyr.languageTag || 'und',
          format: lyr.format,
          contentText: lyr.contentText ?? '',
          sourceAssetId: lyr.source?.id ?? '',
          offsetMs: lyr.offsetMs ?? 0,
          defaultLyrics: lyr.defaultLyrics
        }))
      }
    })
  } else {
    draft.musicTracks = []
  }

  if (current.content.kind === 'GALLERY') {
    draft.galleryImages = current.content.images.map((img) => {
      if (img.source.url) previews[img.source.id] = img.source.url
      if (img.title && !names[img.source.id]) names[img.source.id] = img.title
      return {
        ...(img.id ? { imageId: img.id } : {}),
        assetId: img.source.id,
        title: img.title,
        caption: img.caption,
        altText: img.altText
      }
    })
  } else {
    draft.galleryImages = []
  }

  if (current.content.kind === 'GAME') {
    draft.gameShowcaseMedia = (current.content.media ?? []).map((item) => {
      if (item.source.url) previews[item.source.id] = item.source.url
      if (item.label && !names[item.source.id]) names[item.source.id] = item.label
      return {
        key: gameDraftKey('media', item.source.id),
        assetId: item.source.id,
        kind: item.source.mimeType?.startsWith('video/') ? 'VIDEO' : 'IMAGE',
        label: item.label
      }
    })
    draft.gameReleases = current.content.releases.map(rel => ({
      key: gameDraftKey('release', rel.id || undefined),
      ...(rel.id ? { releaseId: rel.id } : {}),
      versionName: rel.versionName,
      releaseDate: rel.releaseDate ?? '',
      notes: rel.notes,
      packages: rel.packages.map((pkg) => {
        if ((pkg.fileName || pkg.label) && !names[pkg.source.id]) {
          names[pkg.source.id] = pkg.fileName || pkg.label
        }
        return {
          key: gameDraftKey('package', pkg.id || undefined),
          ...(pkg.id ? { packageId: pkg.id } : {}),
          assetId: pkg.source.id,
          label: pkg.label,
          platform: pkg.platform,
          architecture: pkg.architecture
        }
      }),
      links: rel.links.map(link => ({
        key: gameDraftKey('link', link.id || undefined),
        ...(link.id ? { linkId: link.id } : {}),
        label: link.label,
        url: link.url ?? '',
        extractionCode: link.extractionCode ?? '',
        platform: link.platform,
        downloadPolicy: link.downloadPolicy ?? 'ALLOW'
      }))
    }))
  } else {
    draft.gameShowcaseMedia = []
    draft.gameReleases = []
  }

  assetNames.value = names
  assetPreviewUrls.value = previews

  const policies: Record<string, DownloadPolicy> = {}
  for (const res of current.downloads?.resources ?? []) {
    policies[res.assetId] = res.policy
  }
  draft.downloadPolicies = policies

  const primarySet = new Set(activePrimaryAssetIds.value)
  draft.extraDownloads = (current.downloads?.resources ?? [])
    .filter(res => !primarySet.has(res.assetId))
    .map(res => ({
      assetId: res.assetId,
      filename: res.filename || names[res.assetId] || `#${res.assetId}`,
      policy: res.policy
    }))

  initialTaxonomyFingerprint.value = currentTaxonomyFingerprint.value
  initialDownloadsFingerprint.value = currentDownloadsFingerprint.value
  initialVideoFingerprint.value = currentVideoFingerprint.value
  initialMusicFingerprint.value = currentMusicFingerprint.value
  initialGalleryFingerprint.value = currentGalleryFingerprint.value
  initialGameReleasesFingerprint.value = currentGameReleasesFingerprint.value
  initialGameMediaFingerprint.value = currentGameMediaFingerprint.value

  const states: Record<string, ChapterEditState> = {}
  if (current.content.kind === 'LITERATURE') {
    current.content.chapters.forEach((chapter, index) => {
      const key = chapterEditKey(chapter, index)
      const inlineBody = chapter.bodyHtml !== undefined && chapter.bodyHtml !== null
      states[key] = {
        originalTitle: chapter.title,
        originalBodyHtml: inlineBody ? (chapter.bodyHtml ?? '') : '',
        title: chapter.title,
        bodyHtml: inlineBody ? (chapter.bodyHtml ?? '') : '',
        loaded: inlineBody || !chapter.id
      }
    })
    const firstKey = current.content.chapters.length ? chapterEditKey(current.content.chapters[0]!, 0) : ''
    selectedChapterId.value = firstKey
    chapterStates.value = states
    chapterLoadError.value = null
    if (firstKey) void ensureChapterLoaded(firstKey)
  } else {
    selectedChapterId.value = ''
    chapterStates.value = {}
    chapterLoadError.value = null
  }
}

function toggleTaxonomyTerm(termId: string) {
  if (props.busy) return
  const selected = new Set(draft.taxonomyTermIds)
  if (selected.has(termId)) selected.delete(termId)
  else selected.add(termId)
  draft.taxonomyTermIds = [...selected]
}

async function ensureChapterLoaded(chapterKeyStr: string) {
  const currentState = chapterStates.value[chapterKeyStr]
  const item = literatureChapterItems.value.find(entry => entry.key === chapterKeyStr)
  if (!chapterKeyStr || !currentState || currentState.loaded || !item?.chapter.id || removedChapterKeys.value.has(chapterKeyStr)) return
  const realChapterId = item.chapter.id
  const epoch = resetEpoch
  const expectedArticleKey = `${props.detail.id}:${props.detail.version}`
  const request = chapterScope.begin(true)
  chapterLoadingId.value = chapterKeyStr
  chapterLoadError.value = null
  try {
    const loaded = await (props.fetchChapter ?? fetchReviewChapter)(props.detail.id, realChapterId, {
      apiBase: config.public.apiBase as string | undefined,
      signal: request.signal
    })
    if (!request.current() || epoch !== resetEpoch || `${props.detail.id}:${props.detail.version}` !== expectedArticleKey) return
    const latest = chapterStates.value[chapterKeyStr]
    if (!latest) return
    chapterStates.value = {
      ...chapterStates.value,
      [chapterKeyStr]: {
        originalTitle: loaded.title || latest.originalTitle,
        originalBodyHtml: loaded.bodyHtml,
        title: latest.title !== latest.originalTitle ? latest.title : (loaded.title || latest.originalTitle),
        bodyHtml: loaded.bodyHtml,
        loaded: true
      }
    }
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (epoch === resetEpoch && selectedChapterId.value === chapterKeyStr) {
      chapterLoadError.value = resolveErrorMessage(error, t, `${EDITOR}.chapters.loadFailed`)
    }
  } finally {
    if (epoch === resetEpoch && chapterLoadingId.value === chapterKeyStr) {
      chapterLoadingId.value = ''
    }
    request.finish()
  }
}

function toggleRemoveActiveChapter() {
  const key = selectedChapterId.value
  if (!key || props.busy) return
  const next = new Set(removedChapterKeys.value)
  if (next.has(key)) {
    next.delete(key)
    removedChapterKeys.value = next
    void ensureChapterLoaded(key)
    return
  }
  if (remainingChapterCount.value <= 1) return
  next.add(key)
  removedChapterKeys.value = next
}

function onSelectChapter(event: Event) {
  const nextId = textOf(event)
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

function isChapterDirty(chapterKeyStr: string): boolean {
  if (removedChapterKeys.value.has(chapterKeyStr)) return false
  const state = chapterStates.value[chapterKeyStr]
  return Boolean(state?.loaded && (state.title.trim() !== state.originalTitle || state.bodyHtml !== state.originalBodyHtml))
}

function chapterOptionLabel(item: EditableChapterItem): string {
  const state = chapterStates.value[item.key]
  const shownTitle = state?.title.trim() || item.chapter.title
  const base = `${t('admin.content.review.preview.literature.chapterNumber', { number: item.index + 1 })} · ${shownTitle}`
  const badges: string[] = []
  if (!item.chapter.id) badges.push(t(`${EDITOR}.chapters.newInRevisionBadge`))
  if (removedChapterKeys.value.has(item.key)) badges.push(t(`${EDITOR}.chapters.removedBadge`))
  else if (isChapterDirty(item.key)) badges.push(t(`${EDITOR}.chapters.modifiedBadge`))
  return badges.length ? `${base} (${badges.join(' · ')})` : base
}

function save() {
  if (!canSave.value) return
  const payload: ModeratorRevisionPayload = {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    coverAssetId: draft.coverAssetId,
    rating: draft.rating,
    visibility: draft.visibility,
    tags: [...draft.tags],
    note: draft.note.trim(),
    version: props.detail.version
  }

  if (currentTaxonomyFingerprint.value !== initialTaxonomyFingerprint.value) {
    const activeTermIds = new Set(taxonomyTerms.value.map(term => term.id))
    payload.taxonomyTermIds = draft.taxonomyTermIds.filter(id => activeTermIds.size === 0 || activeTermIds.has(id))
  }

  let structuredChanged = false
  if (props.detail.type === 'VIDEO') {
    if (currentVideoFingerprint.value !== initialVideoFingerprint.value) {
      payload.videoEpisodes = serializedVideoEpisodes.value
      structuredChanged = true
    }
  } else if (props.detail.type === 'MUSIC') {
    payload.musicMetadata = {
      albumTitle: draft.musicAlbumTitle.trim() || null,
      albumArtist: draft.musicAlbumArtist.trim() || null,
      releaseDate: draft.musicReleaseDate.trim() || null
    }
    if (currentMusicFingerprint.value !== initialMusicFingerprint.value) {
      payload.musicTracks = serializedMusicTracks.value
      structuredChanged = true
    }
  } else if (props.detail.type === 'GALLERY') {
    payload.galleryLayout = draft.galleryLayout
    if (currentGalleryFingerprint.value !== initialGalleryFingerprint.value) {
      payload.galleryImages = serializedGalleryImages.value
      structuredChanged = true
    }
  } else if (props.detail.type === 'GAME') {
    payload.gameMetadata = {
      developer: draft.gameDeveloper.trim() || null,
      engine: draft.gameEngine.trim() || null,
      releaseDate: draft.gameReleaseDate.trim() || null
    }
    if (currentGameReleasesFingerprint.value !== initialGameReleasesFingerprint.value) {
      payload.gameReleases = serializedGameReleases.value
      structuredChanged = true
    }
    if (currentGameMediaFingerprint.value !== initialGameMediaFingerprint.value) {
      payload.gameMedia = serializedGameMedia.value
      structuredChanged = true
    }
  } else if (props.detail.type === 'LITERATURE') {
    if (dirtyChapters.value.length > 0) payload.chapters = dirtyChapters.value
    if (removedChapterIds.value.length > 0) payload.removedChapterIds = removedChapterIds.value
    if (removedChapterPositions.value.length > 0) payload.removedChapterPositions = removedChapterPositions.value
  }

  if (structuredChanged || currentDownloadsFingerprint.value !== initialDownloadsFingerprint.value) {
    payload.downloads = {
      resources: serializedDownloadResources.value,
      ebookPolicy: draft.ebookPolicy
    }
  }

  emit('save', payload)
}

function focusNote() {
  inspectorRef.value?.focusNote()
}

defineExpose({ triggerSave: save, focusNote, status })
</script>

<!-- Material Web components use native named slots. -->
<template>
  <div data-testid="review-moderator-editor" class="moderator-editor">
    <!-- 左主栏：聚焦作品题头简介、五类结构化主媒体（内联下载配权 + 媒体库双轨选取）、正文与独立附加下载 -->
    <div class="moderator-editor__main">
      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-file-pen-line" class="size-4" /></span>
            <div class="min-w-0">
              <h3>{{ t(`${EDITOR}.info.heading`) }}</h3>
              <p v-if="editingPendingRevision">
                {{ t(`${EDITOR}.info.pendingRevisionHint`) }}
              </p>
            </div>
          </div>
        </header>

        <div class="editor-card__fields">
          <md-outlined-text-field
            class="material-field"
            data-testid="review-editor-title"
            :label="t(`${EDITOR}.info.title`)"
            required
            :value="draft.title"
            :maxlength="200"
            :disabled="busy || undefined"
            @input="draft.title = textOf($event)"
          />

          <md-outlined-text-field
            class="material-field"
            type="textarea"
            :label="t(`${EDITOR}.info.summary`)"
            :rows="3"
            :value="draft.summary"
            :maxlength="500"
            :disabled="busy || undefined"
            @input="draft.summary = textOf($event)"
          />

          <div v-if="detail.type === 'GAME'" class="triple-metadata-grid" data-testid="review-editor-game-metadata">
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-developer"
              :label="t(`${EDITOR}.game.developer`)"
              :value="draft.gameDeveloper"
              :maxlength="200"
              :disabled="busy || undefined"
              @input="draft.gameDeveloper = textOf($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-engine"
              :label="t(`${EDITOR}.game.engine`)"
              :value="draft.gameEngine"
              :maxlength="100"
              :disabled="busy || undefined"
              @input="draft.gameEngine = textOf($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-game-release-date"
              :label="t(`${EDITOR}.game.releaseDate`)"
              placeholder="YYYY-MM-DD"
              :value="draft.gameReleaseDate"
              :disabled="busy || undefined"
              :error="gameDateInvalid || undefined"
              :error-text="gameDateInvalid ? t(`${EDITOR}.game.releaseDateInvalid`) : undefined"
              @input="draft.gameReleaseDate = textOf($event)"
            />
          </div>

          <div v-else-if="detail.type === 'MUSIC'" class="triple-metadata-grid" data-testid="review-editor-music-metadata">
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-album"
              :label="t(`${EDITOR}.music.albumTitle`)"
              :value="draft.musicAlbumTitle"
              :maxlength="200"
              :disabled="busy || undefined"
              @input="draft.musicAlbumTitle = textOf($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-artist"
              :label="t(`${EDITOR}.music.albumArtist`)"
              :value="draft.musicAlbumArtist"
              :maxlength="200"
              :disabled="busy || undefined"
              @input="draft.musicAlbumArtist = textOf($event)"
            />
            <md-outlined-text-field
              class="material-field"
              data-testid="review-editor-music-release-date"
              :label="t(`${EDITOR}.music.releaseDate`)"
              placeholder="YYYY-MM-DD"
              :value="draft.musicReleaseDate"
              :disabled="busy || undefined"
              :error="musicDateInvalid || undefined"
              :error-text="musicDateInvalid ? t(`${EDITOR}.game.releaseDateInvalid`) : undefined"
              @input="draft.musicReleaseDate = textOf($event)"
            />
          </div>
        </div>
      </section>

      <!-- 按品类挂载单一真源结构化编辑面板（主媒体 + 关联字幕/歌词/图注/网盘链接 + 就地下载配权 + 媒体库选取） -->
      <ModeratorVideoEditor
        v-if="detail.type === 'VIDEO'"
        :episodes="draft.videoEpisodes"
        :policies="draft.downloadPolicies"
        :asset-names="assetNames"
        :disabled="busy"
        @update:episodes="draft.videoEpisodes = $event"
        @update:policy="setSinglePolicy"
        @asset-uploaded="onAssetRegistered"
      />

      <ModeratorMusicEditor
        v-else-if="detail.type === 'MUSIC'"
        :tracks="draft.musicTracks"
        :policies="draft.downloadPolicies"
        :asset-names="assetNames"
        :disabled="busy"
        @update:tracks="draft.musicTracks = $event"
        @update:policy="setSinglePolicy"
        @asset-uploaded="onAssetRegistered"
      />

      <ModeratorGalleryEditor
        v-else-if="detail.type === 'GALLERY'"
        :images="draft.galleryImages"
        :policies="draft.downloadPolicies"
        :asset-names="assetNames"
        :preview-urls="assetPreviewUrls"
        :disabled="busy"
        @update:images="draft.galleryImages = $event"
        @update:policy="setSinglePolicy"
        @batch-policy="setBatchPolicies"
        @asset-uploaded="onAssetRegistered"
      />

      <ModeratorGameEditor
        v-else-if="detail.type === 'GAME'"
        :releases="draft.gameReleases"
        :showcase-media="draft.gameShowcaseMedia"
        :policies="draft.downloadPolicies"
        :asset-names="assetNames"
        :preview-urls="assetPreviewUrls"
        :disabled="busy"
        @update:releases="draft.gameReleases = $event"
        @update:showcase-media="draft.gameShowcaseMedia = $event"
        @update:policy="setSinglePolicy"
        @asset-uploaded="onAssetRegistered"
      />

      <section v-else-if="detail.type === 'LITERATURE' && literatureChapterItems.length" class="editor-card" data-testid="review-editor-chapters">
        <header class="editor-card__header">
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-book-open-check" class="size-4" /></span>
            <div class="flex min-w-0 items-center gap-2">
              <h3>{{ t(`${EDITOR}.chapters.heading`) }}</h3>
              <span class="chapter-total-pill">{{ literatureChapterItems.length }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-if="dirtyChapters.length" class="chapter-dirty-pill" data-testid="review-editor-dirty-chapters">
              {{ t(`${EDITOR}.chapters.dirtyCount`, { count: dirtyChapters.length }) }}
            </span>
            <span v-if="removedChapterKeys.size" class="chapter-removed-pill" data-testid="review-editor-removed-chapters">
              {{ t(`${EDITOR}.chapters.removedCount`, { count: removedChapterKeys.size }) }}
            </span>
          </div>
        </header>

        <div class="editor-card__fields">
          <div class="chapter-select-row">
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
                v-for="item in literatureChapterItems"
                :key="item.key"
                :value="item.key"
                :display-text="chapterOptionLabel(item)"
              >
                <div slot="headline">
                  {{ chapterOptionLabel(item) }}
                </div>
              </md-select-option>
            </md-outlined-select>

            <md-filled-tonal-button
              v-if="isActiveChapterRemoved"
              class="chapter-remove-btn"
              data-testid="review-editor-chapter-restore"
              :disabled="busy || undefined"
              @click="toggleRemoveActiveChapter"
            >
              <UIcon slot="icon" name="i-lucide-undo-2" class="size-4" />
              {{ t(`${EDITOR}.chapters.restoreChapter`) }}
            </md-filled-tonal-button>
            <md-outlined-button
              v-else-if="literatureChapterItems.length > 1"
              class="ui-danger-action-outlined chapter-remove-btn"
              data-testid="review-editor-chapter-remove"
              :disabled="busy || remainingChapterCount <= 1 || undefined"
              :title="remainingChapterCount <= 1 ? t(`${EDITOR}.chapters.minOneChapterHint`) : undefined"
              @click="toggleRemoveActiveChapter"
            >
              <UIcon slot="icon" name="i-lucide-trash-2" class="size-4" />
              {{ t(`${EDITOR}.chapters.removeChapter`) }}
            </md-outlined-button>
          </div>

          <div v-if="isActiveChapterRemoved" class="chapter-removed-banner" data-testid="review-editor-chapter-removed-notice">
            <UIcon name="i-lucide-trash-2" class="mt-0.5 size-4 shrink-0" />
            <span>{{ t(`${EDITOR}.chapters.removedNotice`, { title: activeChapterState?.title || activeChapterItem?.chapter.title || '' }) }}</span>
          </div>
          <p v-else-if="chapterLoadingId" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${EDITOR}.chapters.loading`) }}
          </p>
          <LoadErrorState
            v-else-if="chapterLoadError"
            compact
            :pending="chapterLoadingId === selectedChapterId"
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
              @input="updateActiveChapterTitle(textOf($event))"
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

      <!-- 作品正文 / 小说导读 -->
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

      <!-- 单一真源：独立附加下载文件与小说整书导出权限（自动排除上方主媒体已占用资产） -->
      <ModeratorExtraDownloadsEditor
        :article-type="detail.type"
        :extra-files="draft.extraDownloads"
        :ebook-policy="draft.ebookPolicy"
        :excluded-asset-ids="activePrimaryAssetIds"
        :disabled="busy"
        @update:extra-files="draft.extraDownloads = $event"
        @update:ebook-policy="draft.ebookPolicy = $event"
        @asset-uploaded="onAssetRegistered"
      />
    </div>

    <!-- 右侧属性栏（Inspector）：修订说明与改动摘要 + 封面（媒体库/上传/移除）+ 公开范围与分级 + 分组分类与标签 -->
    <ModeratorInspectorAside
      ref="inspectorRef"
      class="moderator-editor__aside"
      :article-type="detail.type"
      :author-name="authorName"
      :editing-pending-revision="editingPendingRevision"
      :cover-asset-id="draft.coverAssetId"
      :cover-preview-url="selectedCoverUrl"
      :cover-filename="selectedCoverFilename"
      :visibility="draft.visibility"
      :rating="draft.rating"
      :gallery-layout="draft.galleryLayout"
      :taxonomy-terms="taxonomyTerms"
      :selected-term-ids="draft.taxonomyTermIds"
      :tags="draft.tags"
      :note="draft.note"
      :changed-fields="changedFields"
      :save-block-reason="saveBlockReason"
      :can-save="canSave"
      :busy="busy"
      @update:cover-asset-id="draft.coverAssetId = $event"
      @update:visibility="draft.visibility = $event"
      @update:rating="draft.rating = $event"
      @update:gallery-layout="draft.galleryLayout = $event"
      @toggle-term="toggleTaxonomyTerm"
      @update:tags="draft.tags = $event"
      @update:note="draft.note = $event"
      @asset-uploaded="onAssetRegistered"
      @cancel="emit('cancel')"
      @save="save"
    />

    <!-- 工作区单一共享受控媒体库弹窗（原作者作品级素材 / 审核员本人素材） -->
    <MediaAssetLibraryDialog
      v-if="mediaLibrary.open.value"
      :open="mediaLibrary.open.value"
      :kinds="mediaLibrary.kinds.value"
      :multiple="mediaLibrary.multiple.value"
      :max="mediaLibrary.max.value"
      :used-ids="mediaLibrary.usedIds.value"
      :purpose="mediaLibrary.purpose.value"
      :scopes="mediaLibrary.scopes.value"
      :title-override="mediaLibrary.titleOverride.value"
      :loader="mediaLibrary.loader"
      @update:open="mediaLibrary.open.value = $event"
      @select="mediaLibrary.onSelect"
      @select-many="mediaLibrary.onSelectMany"
    />
  </div>
</template>

<style scoped src="../../../assets/css/moderator-editor.css" />

<style scoped>
.editor-card__header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.editor-card__header p {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  line-height: 1.45;
}

.editor-card__fields {
  display: grid;
  gap: 16px;
}

.triple-metadata-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.chapter-total-pill {
  display: inline-flex;
  min-width: 22px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 7px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.chapter-dirty-pill {
  border-radius: 9999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.chapter-removed-pill {
  border-radius: 9999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.chapter-select-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}

.chapter-remove-btn {
  flex-shrink: 0;
  --md-outlined-button-container-height: 44px;
  --md-filled-tonal-button-container-height: 44px;
}

.chapter-removed-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--md-sys-color-on-error-container);
  background: color-mix(in srgb, var(--md-sys-color-error-container) 62%, transparent);
}

.material-field {
  width: 100%;
  min-width: 0;
}

@media (max-width: 780px) {
  .triple-metadata-grid,
  .chapter-select-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
