<script setup lang="ts">
/**
 * 审核工作台右侧一体式检查器卡片（Unified Inspector Sheet · MDUI 2 无边框色调架构）：
 * - 顶部全出血高清封面直切衔接下方主体（无雾化渐变遮罩、无毛玻璃模糊过渡、无外跳原图悬浮标），点击封面唤起页内灯箱；
 * - 紧接封面下方为去嵌套盒的「作者与状态一体头」（剔除冗余工程 ID 与乐观锁版本号），再以同心圆角分段胶囊切换「概览 / 素材 / 记录」；
 * - 素材列表统一支持页内灯箱看图与后台授权许可下载，彻底杜绝直连 `/content` 触发网关 `embedding` 或 `403` 拦截。
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { createTablistIds } from '../../../composables/ui/useTablist'
import StatusBadge, { type StatusTone } from '../../ui/StatusBadge.vue'
import ReviewEmptyState from './ReviewEmptyState.vue'
import ReviewInspectorPanel from './ReviewInspectorPanel.vue'
import ReviewInspectorTabs from './ReviewInspectorTabs.vue'
import ReviewInspectorTimeline from './ReviewInspectorTimeline.vue'
import { useAdminMediaDownload } from '../../../composables/admin/useAdminMediaDownload'
import { useImageLightbox } from '../../../composables/ui/useImageLightbox'
import type { ArticleTaxonomyTerm, ContentArticleDetail } from '../../../features/content/model/article'
import type { ContentReviewDetail, ReviewEvent, ReviewMediaItem } from '../../../features/content/model/review'
import { GAME_PLATFORMS } from '../../../features/content/model/game'
import { safeImageUrl } from '../../../utils/safeUrl'
import { formatFileSize } from '../../../utils/fileSize'
import { textOf } from '../../../utils/controlValue'
import { formatBusinessTimestamp } from '../../../utils/dateTime'

const InspectorGameDeliverables = defineAsyncComponent(() => import('./inspector/InspectorGameDeliverables.vue'))

interface InspectorSpecItem {
  key: string
  icon: string
  label: string
  value?: string
  muted?: boolean
  badgeTone?: StatusTone
  pills?: string[]
  pillTone?: StatusTone
}

type InspectorTab = 'overview' | 'media' | 'history'

const MEDIA_COLLAPSE_LIMIT = 6
const inspectorTabsPrefix = `review-inspector-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const overviewPanelIds = createTablistIds(inspectorTabsPrefix, 'overview')
const mediaPanelIds = createTablistIds(inspectorTabsPrefix, 'media')
const historyPanelIds = createTablistIds(inspectorTabsPrefix, 'history')

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  /** 嵌入侧栏时由外层容器提供边界，封面与正文均贴边展示。 */
  embedded?: boolean
  /** 左栏当前正在预览的作品版本 */
  article: ContentArticleDetail
  /** 线上基准作品版本：预览待审修订稿时用于就地标注游戏版本、包体或网盘变更 */
  baseline?: ContentArticleDetail | null
  /** 内部审核备注：随审核动作写入审计历史，仅审核团队可见 */
  note: string
  /** 审核员进入修订模式时隐藏备注输入 */
  editing?: boolean
  /** 从待审队列进入时剩余待审篇数（含当前稿件） */
  queueRemaining?: number | null
}>(), { embedded: false, baseline: null, editing: false, queueRemaining: null })

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ 'update:note': [note: string] }>()

const INSPECTOR = 'admin.content.review.inspector'
const WORKBENCH = 'admin.content.review.workbench'
const { t, te, locale } = useI18n()
const { openImageLightbox } = useImageLightbox()
const { isDownloading, downloadMediaAsset } = useAdminMediaDownload()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

const activeTab = ref<InspectorTab>('overview')
const pendingLabel = computed(() => props.detail.pending ? t(`${WORKBENCH}.pending.${props.detail.pending}`) : t(`${WORKBENCH}.pending.none`))
const pendingTone = computed<StatusTone>(() => {
  if (props.detail.pending === 'REVISION') return 'info'
  if (props.detail.pending === 'SUBMISSION') return 'warning'
  return 'neutral'
})
const statusTone = computed<StatusTone>(() => {
  if (props.detail.status === 'PUBLISHED') return 'success'
  if (props.detail.status === 'REJECTED') return 'danger'
  if (props.detail.status === 'IN_REVIEW') return 'warning'
  return 'neutral'
})
const resolvedCoverUrl = computed(() => safeImageUrl(props.article.cover?.url))
const summary = computed(() => props.article.summary?.trim())
const coverNote = computed(() => props.article.cover
  ? t(`${INSPECTOR}.work.coverUnavailable`, { id: props.article.cover.id })
  : t(`${INSPECTOR}.work.coverEmpty`))
const authorName = computed(() => props.detail.author.nickname || props.detail.author.username)
const avatarFailed = ref(false)
const authorAvatar = computed(() => avatarFailed.value ? '' : safeImageUrl(props.detail.current.author?.avatarUrl))

const baselineGame = computed(() => props.baseline?.content.kind === 'GAME' ? props.baseline.content : null)

function collectGameDeliverableIds(target: ContentArticleDetail | null | undefined): Set<string> {
  const ids = new Set<string>()
  if (!target || target.content.kind !== 'GAME') return ids
  for (const release of target.content.releases) {
    for (const pkg of release.packages) {
      if (pkg.source.id) ids.add(pkg.source.id)
    }
  }
  for (const res of target.downloads?.resources ?? []) {
    if (res.kind !== 'IMAGE' && res.assetId) ids.add(res.assetId)
  }
  return ids
}

const gameDeliverableInfo = computed(() => {
  if (props.article.content.kind !== 'GAME') {
    return { assetIds: new Set<string>(), count: 0, hasAny: false }
  }
  const packageIds = new Set<string>()
  let count = 0
  let hasMeta = false
  for (const release of props.article.content.releases) {
    if (release.versionName.trim() || release.notes.trim()) hasMeta = true
    count += release.packages.length + release.links.length
    for (const pkg of release.packages) {
      if (pkg.source.id) packageIds.add(pkg.source.id)
    }
  }
  const allAssetIds = new Set([
    ...packageIds,
    ...collectGameDeliverableIds(props.detail.current),
    ...collectGameDeliverableIds(props.detail.proposed)
  ])
  for (const res of props.article.downloads?.resources ?? []) {
    if (!packageIds.has(res.assetId) && res.kind !== 'IMAGE') {
      allAssetIds.add(res.assetId)
      count += 1
    }
  }
  return { assetIds: allAssetIds, count, hasAny: count > 0 || hasMeta }
})

const baseMediaItems = computed(() => {
  if (props.article.content.kind !== 'GAME') return props.detail.media
  const excludedIds = gameDeliverableInfo.value.assetIds
  const activeShowcaseIds = props.detail.proposed
    ? new Set([
        props.article.cover?.id ?? '',
        ...(props.article.content.media ?? []).map(item => item.source.id)
      ].filter(Boolean))
    : null
  return props.detail.media.filter((item) => {
    if (excludedIds.has(item.id) || item.role === 'GAME_PACKAGE') return false
    if (activeShowcaseIds && (item.role === 'GAME_MEDIA' || item.role === 'COVER')) {
      return activeShowcaseIds.has(item.id)
    }
    return true
  })
})

const mediaTabCount = computed(() => baseMediaItems.value.length + gameDeliverableInfo.value.count)

const tabItems = computed<Array<{ key: InspectorTab, label: string, count?: number, testId: string }>>(() => [
  { key: 'overview', label: t(`${INSPECTOR}.tabs.overview`), testId: 'review-inspector-tab-overview' },
  { key: 'media', label: t(`${INSPECTOR}.tabs.media`), count: mediaTabCount.value, testId: 'review-inspector-tab-media' },
  { key: 'history', label: t(`${INSPECTOR}.tabs.history`), count: props.detail.history.length || undefined, testId: 'review-inspector-tab-history' }
])

const gamePlatforms = computed<string[]>(() => {
  if (props.article.content.kind !== 'GAME') return []
  const declared = new Set<string>(
    props.article.content.releases
      .flatMap(release => [...release.packages, ...release.links])
      .map(item => item.platform)
  )
  return GAME_PLATFORMS
    .filter(platform => platform !== 'OTHER' && declared.has(platform))
    .map(platform => t(`game.detail.platforms.${platform}`))
})

function downloadPolicyTone(policy: string): StatusTone {
  if (policy === 'ALLOW') return 'success'
  if (policy === 'DISABLED' || policy === 'DISABLE') return 'danger'
  if (policy === 'PASS') return 'warning'
  return 'info'
}

const articleTypeIcon = computed<string>(() => {
  switch (props.detail.type) {
    case 'VIDEO':
      return 'i-lucide-clapperboard'
    case 'MUSIC':
      return 'i-lucide-music'
    case 'GALLERY':
      return 'i-lucide-image'
    case 'LITERATURE':
      return 'i-lucide-book-open'
    case 'GAME':
      return 'i-lucide-gamepad-2'
    default:
      return 'i-lucide-file-text'
  }
})

const visibilityTone = computed<StatusTone>(() => {
  if (props.article.visibility === 'PUBLIC') return 'success'
  if (props.article.visibility === 'MEMBERS_ONLY') return 'info'
  if (props.article.visibility === 'UNLISTED') return 'warning'
  return 'neutral'
})

const visibilityIcon = computed<string>(() => {
  if (props.article.visibility === 'PUBLIC') return 'i-lucide-globe'
  if (props.article.visibility === 'MEMBERS_ONLY') return 'i-lucide-users'
  if (props.article.visibility === 'UNLISTED') return 'i-lucide-eye-off'
  return 'i-lucide-lock'
})

const ratingTone = computed<StatusTone>(() => {
  if (props.article.rating === 'ADULT') return 'danger'
  if (props.article.rating === 'TEEN') return 'warning'
  return 'info'
})

const typeSpecs = computed<InspectorSpecItem[]>(() => {
  const content = props.article.content
  const unset = t(`${INSPECTOR}.specs.unset`)
  switch (content.kind) {
    case 'GAME': {
      const versions = [...new Set(content.releases.map(item => item.versionName.trim()).filter(Boolean))]
      const developer = content.developer.trim()
      const engine = content.engine.trim()
      const items: InspectorSpecItem[] = []
      if (gamePlatforms.value.length) {
        items.push({
          key: 'platforms',
          icon: 'i-lucide-monitor-smartphone',
          label: t(`${INSPECTOR}.specs.platforms`),
          pills: gamePlatforms.value,
          pillTone: 'info'
        })
      }
      items.push(
        { key: 'developer', icon: 'i-lucide-building-2', label: t(`${INSPECTOR}.specs.developer`), value: developer || unset, muted: !developer },
        { key: 'engine', icon: 'i-lucide-cpu', label: t(`${INSPECTOR}.specs.engine`), value: engine || unset, muted: !engine, badgeTone: engine ? 'neutral' : undefined },
        { key: 'releaseDate', icon: 'i-lucide-calendar-check-2', label: t(`${INSPECTOR}.specs.releaseDate`), value: content.releaseDate || unset, muted: !content.releaseDate },
        { key: 'releaseCount', icon: 'i-lucide-layers', label: t(`${INSPECTOR}.specs.releaseCount`), value: t(`${INSPECTOR}.specs.releaseCountValue`, { count: content.releases.length }) }
      )
      if (versions.length) {
        items.push({ key: 'versions', icon: 'i-lucide-tag', label: t(`${INSPECTOR}.specs.versions`), pills: versions, pillTone: 'primary' })
      }
      return items
    }
    case 'LITERATURE': {
      const words = content.wordCount || content.chapters.reduce((sum, chapter) => sum + (chapter.wordCount || 0), 0)
      const minutes = content.readingMinutes || (words > 0 ? Math.max(1, Math.ceil(words / 500)) : 0)
      const ebookPolicy = props.article.downloads?.ebookPolicy ?? 'ALLOW'
      const items: InspectorSpecItem[] = [
        { key: 'chapters', icon: 'i-lucide-list-ordered', label: t(`${INSPECTOR}.specs.chapters`), value: t(`${INSPECTOR}.specs.chapterCountValue`, { count: content.chapters.length }) },
        { key: 'wordCount', icon: 'i-lucide-file-text', label: t(`${INSPECTOR}.specs.wordCount`), value: t(`${INSPECTOR}.specs.wordCountValue`, { count: numberFormat.value.format(words) }) }
      ]
      if (minutes > 0) {
        items.push({ key: 'readingMinutes', icon: 'i-lucide-clock', label: t(`${INSPECTOR}.specs.readingTime`), value: t(`${INSPECTOR}.specs.readingMinutesValue`, { minutes }) })
      }
      items.push({
        key: 'ebookPolicy',
        icon: 'i-lucide-book-down',
        label: t(`${INSPECTOR}.specs.ebookPolicy`),
        value: t(`download.settings.policies.${ebookPolicy}`),
        badgeTone: downloadPolicyTone(ebookPolicy)
      })
      return items
    }
    case 'MUSIC': {
      const items: InspectorSpecItem[] = [
        { key: 'tracks', icon: 'i-lucide-list-music', label: t(`${INSPECTOR}.specs.tracks`), value: t(`${INSPECTOR}.specs.trackCountValue`, { count: content.tracks.length }) }
      ]
      if (content.albumTitle.trim()) {
        items.unshift({ key: 'albumTitle', icon: 'i-lucide-disc-3', label: t(`${INSPECTOR}.specs.albumTitle`), value: content.albumTitle.trim() })
      }
      if (content.albumArtist.trim()) {
        items.push({ key: 'albumArtist', icon: 'i-lucide-mic-vocal', label: t(`${INSPECTOR}.specs.albumArtist`), value: content.albumArtist.trim() })
      }
      if (content.releaseDate) {
        items.push({ key: 'musicReleaseDate', icon: 'i-lucide-calendar-check-2', label: t(`${INSPECTOR}.specs.musicReleaseDate`), value: content.releaseDate })
      }
      return items
    }
    case 'GALLERY':
      return [
        { key: 'images', icon: 'i-lucide-images', label: t(`${INSPECTOR}.specs.images`), value: t(`${INSPECTOR}.specs.imageCountValue`, { count: content.images.length }) },
        { key: 'layoutStyle', icon: 'i-lucide-layout-dashboard', label: t(`${INSPECTOR}.specs.layoutStyle`), value: translated(`${INSPECTOR}.specs.layouts.${content.layoutStyle}`, content.layoutStyle), badgeTone: 'info' }
      ]
    case 'VIDEO':
      return [
        { key: 'episodes', icon: 'i-lucide-film', label: t(`${INSPECTOR}.specs.episodes`), value: t(`${INSPECTOR}.specs.episodeCountValue`, { count: content.episodes.length }), badgeTone: 'neutral' }
      ]
    default:
      return []
  }
})

const activeMediaRole = ref<string>('ALL')
const mediaExpanded = ref(false)

watch(() => props.detail.id, () => {
  activeTab.value = 'overview'
  avatarFailed.value = false
  activeMediaRole.value = 'ALL'
  mediaExpanded.value = false
})

const checks = computed(() => props.detail.riskFlags.map((code) => {
  const key = `${INSPECTOR}.risk.${code}`
  if (!te(`${key}.title`)) {
    return { code, title: t(`${INSPECTOR}.risk.unknownTitle`), description: t(`${INSPECTOR}.risk.unknownDescription`, { code }) }
  }
  const typedDescKey = `${key}.byType.${props.detail.type}`
  return {
    code,
    title: t(`${key}.title`),
    description: te(typedDescKey) ? t(typedDescKey) : t(`${key}.description`)
  }
}))

const timestamps = computed(() => [
  { key: 'createdAt', icon: 'i-lucide-calendar-plus', value: formatBusinessTimestamp(props.detail.createdAt, { locale: locale.value, preset: 'shortDateTime', invalidFallback: 'raw' }), muted: !props.detail.createdAt },
  { key: 'updatedAt', icon: 'i-lucide-history', value: formatBusinessTimestamp(props.detail.updatedAt, { locale: locale.value, preset: 'shortDateTime', invalidFallback: 'raw' }), muted: !props.detail.updatedAt },
  { key: 'publishedAt', icon: 'i-lucide-rocket', value: formatBusinessTimestamp(props.detail.publishedAt, { locale: locale.value, preset: 'shortDateTime', invalidFallback: 'raw' }), muted: !props.detail.publishedAt }
])

const sortedMedia = computed(() => [...baseMediaItems.value].sort((a, b) => {
  const aAbnormal = a.status !== 'READY' ? 0 : 1
  const bAbnormal = b.status !== 'READY' ? 0 : 1
  return aAbnormal - bAbnormal
}))

const mediaRoleGroups = computed(() => {
  const counts = new Map<string, number>()
  for (const item of baseMediaItems.value) {
    counts.set(item.role, (counts.get(item.role) ?? 0) + 1)
  }
  return [...counts.entries()].map(([role, count]) => ({
    role,
    label: translated(`${INSPECTOR}.roles.${role}`, role),
    count
  }))
})

const filteredMedia = computed(() => activeMediaRole.value === 'ALL'
  ? sortedMedia.value
  : sortedMedia.value.filter(item => item.role === activeMediaRole.value))

const visibleMedia = computed(() => mediaExpanded.value
  ? filteredMedia.value
  : filteredMedia.value.slice(0, MEDIA_COLLAPSE_LIMIT))

const hasCollapsibleMedia = computed(() => filteredMedia.value.length > MEDIA_COLLAPSE_LIMIT)
const downloadPoliciesByAssetId = computed(() => new Map(
  (props.article.downloads?.resources ?? []).map(item => [item.assetId, item.policy])
))

function previewCover() {
  if (!resolvedCoverUrl.value) return
  openImageLightbox({
    title: props.article.title || t(`${INSPECTOR}.work.coverTitle`),
    images: [{
      id: `cover-${props.article.cover?.id ?? props.detail.id}`,
      src: resolvedCoverUrl.value,
      alt: props.article.title || t(`${INSPECTOR}.work.coverTitle`)
    }]
  })
}

function canPreviewMediaImage(media: ReviewMediaItem): boolean {
  return media.status === 'READY' && media.mediaKind === 'IMAGE' && Boolean(safeImageUrl(media.previewUrl))
}

function previewMediaImage(media: ReviewMediaItem) {
  const src = safeImageUrl(media.previewUrl)
  if (!src) return
  const label = mediaName(media)
  openImageLightbox({
    title: label,
    images: [{
      id: `review-media-${media.id}`,
      src,
      alt: label,
      caption: translated(`${INSPECTOR}.roles.${media.role}`, media.role)
    }]
  })
}

function termName(term: ArticleTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.termNameZh : term.termNameEn || term.termNameZh
}

function translated(key: string, fallback: string): string {
  return te(key) ? t(key) : fallback
}

function mediaIcon(media: ReviewMediaItem): string {
  if (media.mediaKind === 'IMAGE') return 'i-lucide-image'
  if (media.mediaKind === 'VIDEO') return 'i-lucide-video'
  if (media.mediaKind === 'AUDIO') return 'i-lucide-audio-lines'
  return 'i-lucide-file'
}

function mediaName(media: ReviewMediaItem): string {
  return media.caption || media.originalFilename || t(`${INSPECTOR}.media.fallback`, { id: media.id })
}

function eventTransition(event: ReviewEvent): string {
  if (event.fromStatus === event.toStatus) return ''
  return `${translated(`creator.status.${event.fromStatus}`, event.fromStatus)} → ${translated(`creator.status.${event.toStatus}`, event.toStatus)}`
}

function eventReasonCode(event: ReviewEvent): string {
  if (!event.reasonCode || event.action === 'REVISE') return ''
  return translated(`admin.content.review.reasonDialog.codes.${event.reasonCode}`, event.reasonCode)
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<template>
  <ReviewInspectorPanel
    v-model:open="open"
    data-testid="review-inspector"
    :embedded="embedded"
    :title="t(`${WORKBENCH}.inspectorToggle`)"
    :close-label="t(`${WORKBENCH}.closeInspector`)"
    :cover-url="resolvedCoverUrl"
    :cover-label="t(`${INSPECTOR}.work.coverTitle`)"
    cover-test-id="review-cover-thumb"
    @preview-cover="previewCover"
  >
    <template v-if="checks.length" #alerts>
      <article
        v-for="check in checks"
        :key="check.code"
        :data-testid="`review-check-${check.code}`"
        :class="{ 'review-check--info': check.code === 'EMPTY_SUMMARY' }"
      >
        <UIcon :name="check.code === 'EMPTY_SUMMARY' ? 'i-lucide-info' : 'i-lucide-triangle-alert'" class="mt-0.5 size-4 shrink-0" />
        <div>
          <strong>{{ check.title }}</strong>
          <p>{{ check.description }}</p>
        </div>
      </article>
    </template>

    <header class="inspector-header">
      <NuxtLink :to="`/admin/users/${detail.author.id}`" target="_blank" class="inspector-author group no-underline">
        <div class="author-avatar">
          <img
            v-if="authorAvatar"
            loading="lazy"
            decoding="async"
            data-testid="review-author-avatar"
            :src="authorAvatar"
            alt=""
            @error="avatarFailed = true"
          >
          <template v-else>{{ authorName.slice(0, 1).toUpperCase() }}</template>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <strong class="truncate text-[13.5px] font-bold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">
              {{ authorName }}
            </strong>
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${INSPECTOR}.author.submissions`) }} {{ detail.author.submissionCount }}<template v-if="detail.author.rejectedCount > 0"> · <em class="not-italic text-[var(--md-sys-color-error)]">{{ t(`${INSPECTOR}.author.rejected`) }} {{ detail.author.rejectedCount }}</em></template>
            </span>
            <UIcon
              name="i-lucide-arrow-up-right"
              class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-colors group-hover:text-[var(--md-sys-color-primary)]"
            />
          </div>
          <span class="mt-0.5 block truncate text-[11.5px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${INSPECTOR}.author.${detail.type === 'GAME' ? 'publisherEyebrow' : 'eyebrow'}`) }} · @{{ detail.author.username }}
          </span>
        </div>
      </NuxtLink>

      <div class="inspector-header__badges">
        <StatusBadge size="sm" :tone="statusTone" :label="t(`creator.status.${detail.status}`)" />
        <StatusBadge
          v-if="detail.pending === 'REVISION'"
          size="sm"
          :tone="pendingTone"
          :label="pendingLabel"
          data-testid="review-pending"
        />
        <span v-else class="sr-only" data-testid="review-pending">{{ pendingLabel }}</span>
      </div>
    </header>

    <div v-if="queueRemaining" class="inspector-queue-pill">
      {{ t(`${WORKBENCH}.queueRemaining`, { count: queueRemaining }) }}
    </div>

    <ReviewInspectorTabs
      v-model="activeTab"
      :items="tabItems"
      :label="t(`${INSPECTOR}.tabs.label`)"
      :id-prefix="inspectorTabsPrefix"
    />

    <div
      v-show="activeTab === 'overview'"
      :id="overviewPanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="overviewPanelIds.tabId"
      class="inspector-pane ui-pane-in"
    >
      <section class="inspector-section" data-testid="review-work-info">
        <span class="sr-only" data-testid="review-article-title">{{ article.title }}</span>
        <div v-if="!resolvedCoverUrl" data-testid="review-cover-thumb" class="work-cover__empty">
          <UIcon name="i-lucide-image-off" class="size-4 shrink-0" />
          <span>{{ coverNote }}</span>
        </div>

        <p
          v-if="summary || !detail.riskFlags.includes('EMPTY_SUMMARY')"
          :class="['work-summary', !resolvedCoverUrl ? 'mt-2.5' : 'mt-0', { 'work-summary--empty': !summary }]"
        >
          {{ summary || t(`${INSPECTOR}.work.summaryEmpty`) }}
        </p>

        <dl v-if="typeSpecs.length" class="prop-list" data-testid="review-type-specs">
          <div
            v-for="spec in typeSpecs"
            :key="spec.key"
            :class="['prop-row', { 'prop-row--wrap': Boolean(spec.pills?.length) }]"
          >
            <dt>
              <UIcon :name="spec.icon" class="prop-row__icon" />
              <span>{{ spec.label }}</span>
            </dt>
            <dd :class="{ 'prop-row__muted': spec.muted }">
              <ul v-if="spec.pills?.length" class="prop-pills">
                <li v-for="pill in spec.pills" :key="pill">
                  <StatusBadge size="sm" :tone="spec.pillTone ?? 'info'" :label="pill" />
                </li>
              </ul>
              <StatusBadge v-else-if="spec.badgeTone && spec.value" size="sm" :tone="spec.badgeTone" :label="spec.value" />
              <span v-else-if="spec.key === 'releaseCount' && gameDeliverableInfo.hasAny" class="inline-flex flex-wrap items-center justify-end gap-1.5">
                <span>{{ spec.value }}</span>
                <md-text-button
                  trailing-icon
                  class="prop-jump-btn"
                  data-testid="review-inspector-jump-media"
                  @click="activeTab = 'media'"
                >
                  {{ t(`${INSPECTOR}.media.viewDeliverables`) }}
                  <UIcon slot="icon" name="i-lucide-arrow-up-right" class="size-3" />
                </md-text-button>
              </span>
              <template v-else>
                {{ spec.value }}
              </template>
            </dd>
          </div>
        </dl>

        <dl class="prop-list" data-testid="review-basics">
          <div class="prop-row">
            <dt>
              <UIcon name="i-lucide-shapes" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.type`) }}</span>
            </dt>
            <dd>
              <StatusBadge size="sm" tone="primary">
                <UIcon :name="articleTypeIcon" class="size-3" />
                <span>{{ t(`creator.types.${detail.type}.label`) }}</span>
              </StatusBadge>
            </dd>
          </div>

          <div class="prop-row prop-row--wrap" data-testid="review-inspector-taxonomy">
            <dt>
              <UIcon name="i-lucide-folder-tree" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.taxonomy`) }}</span>
            </dt>
            <dd>
              <ul v-if="article.taxonomy.length" class="prop-pills">
                <li v-for="term in article.taxonomy" :key="term.termId">
                  <StatusBadge size="sm" tone="info" :label="termName(term)" />
                </li>
              </ul>
              <span v-else class="prop-row__muted">{{ t(`${INSPECTOR}.basics.taxonomyEmpty`) }}</span>
            </dd>
          </div>

          <div class="prop-row">
            <dt>
              <UIcon name="i-lucide-eye" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.visibility`) }}</span>
            </dt>
            <dd>
              <StatusBadge size="sm" :tone="visibilityTone">
                <UIcon :name="visibilityIcon" class="size-3" />
                <span>{{ t(`creator.visibility.${article.visibility}`) }}</span>
              </StatusBadge>
            </dd>
          </div>

          <div class="prop-row">
            <dt>
              <UIcon name="i-lucide-shield-check" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.rating`) }}</span>
            </dt>
            <dd>
              <StatusBadge size="sm" :tone="ratingTone" :label="t(`creator.rating.${article.rating}`)" />
            </dd>
          </div>

          <div v-for="item in timestamps" :key="item.key" class="prop-row">
            <dt>
              <UIcon :name="item.icon" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.${item.key}`) }}</span>
            </dt>
            <dd :class="['tabular-nums', { 'prop-row__muted': item.muted }]">
              {{ item.value }}
            </dd>
          </div>

          <div
            v-if="article.tags.length"
            :class="['prop-row', article.tags.length > 3 ? 'prop-row--stacked' : 'prop-row--wrap']"
            data-testid="review-inspector-tags"
          >
            <dt>
              <UIcon name="i-lucide-hash" class="prop-row__icon" />
              <span>{{ t(`${INSPECTOR}.basics.tags`) }}</span>
              <span v-if="article.tags.length > 3" class="prop-row__count">{{ article.tags.length }}</span>
            </dt>
            <dd>
              <ul :class="['work-labels', { 'work-labels--stacked': article.tags.length > 3 }]">
                <li v-for="tag in article.tags" :key="tag" class="work-chip">
                  #{{ tag }}
                </li>
              </ul>
            </dd>
          </div>
        </dl>

        <p v-if="detail.status === 'REJECTED' && detail.rejectionReason" class="inspector-note inspector-note--error">
          {{ t(`${INSPECTOR}.basics.rejectionReason`, { reason: detail.rejectionReason }) }}
        </p>
        <div v-if="detail.revision" class="inspector-note" data-testid="review-inspector-revision">
          <strong>{{ t(`${INSPECTOR}.revision.${detail.revision.status}`) }}</strong>
          <span>{{ t(`${INSPECTOR}.revision.updatedAt`, { date: formatBusinessTimestamp(detail.revision.updatedAt, { locale, preset: 'shortDateTime', invalidFallback: 'raw' }) }) }}</span>
          <span v-if="detail.revision.submittedAt">{{ t(`${INSPECTOR}.revision.submittedAt`, { date: formatBusinessTimestamp(detail.revision.submittedAt, { locale, preset: 'shortDateTime', invalidFallback: 'raw' }) }) }}</span>
          <span v-if="detail.revision.rejectionReason">{{ t(`${INSPECTOR}.basics.rejectionReason`, { reason: detail.revision.rejectionReason }) }}</span>
        </div>
      </section>

      <section v-if="!editing" class="inspector-section inspector-section--divided">
        <md-outlined-text-field
          class="material-field"
          data-testid="review-internal-note"
          type="textarea"
          :label="t(`${INSPECTOR}.note.label`)"
          :aria-label="t(`${INSPECTOR}.note.label`)"
          :rows="2"
          :value="note"
          :maxlength="1000"
          :placeholder="t(`${INSPECTOR}.note.hint`)"
          @input="emit('update:note', textOf($event))"
        />
      </section>
    </div>

    <div
      v-show="activeTab === 'media'"
      :id="mediaPanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="mediaPanelIds.tabId"
      class="inspector-pane ui-pane-in"
    >
      <InspectorGameDeliverables
        v-if="article.content.kind === 'GAME' && gameDeliverableInfo.hasAny"
        :article-id="detail.id"
        :content="article.content"
        :baseline="baselineGame"
        :downloads="article.downloads"
        :media="detail.media"
        :show-heading="baseMediaItems.length > 0"
      />

      <h4 v-if="article.content.kind === 'GAME' && gameDeliverableInfo.hasAny && baseMediaItems.length" class="media-section-heading">
        {{ t(`${INSPECTOR}.media.visualMediaHeading`) }}
      </h4>

      <md-chip-set v-if="mediaRoleGroups.length > 1" class="media-role-pills">
        <md-filter-chip
          :label="`${t(`${INSPECTOR}.media.allRoles`)} ${baseMediaItems.length}`"
          :selected="activeMediaRole === 'ALL' || undefined"
          @click.prevent="activeMediaRole = 'ALL'; mediaExpanded = false"
        />
        <md-filter-chip
          v-for="group in mediaRoleGroups"
          :key="group.role"
          :label="`${group.label} ${group.count}`"
          :selected="activeMediaRole === group.role || undefined"
          @click.prevent="activeMediaRole = group.role; mediaExpanded = false"
        />
      </md-chip-set>

      <template v-if="filteredMedia.length">
        <ul class="compact-media-list">
          <li v-for="media in visibleMedia" :key="`${media.role}-${media.id}`">
            <div class="compact-media-list__icon">
              <UIcon :name="mediaIcon(media)" class="size-4" />
            </div>
            <div class="min-w-0 flex-1">
              <strong class="compact-media-list__title" :title="mediaName(media)">{{ mediaName(media) }}</strong>
              <p class="compact-media-list__meta">
                {{ translated(`${INSPECTOR}.roles.${media.role}`, media.role) }}<template v-if="media.byteSize">
                  · {{ formatFileSize(media.byteSize) }}
                </template>
                · <em :class="{ 'media-status--error': media.status !== 'READY' }">{{ translated(`${INSPECTOR}.mediaStatus.${media.status}`, media.status) }}</em>
                <template v-if="downloadPoliciesByAssetId.get(media.id)">
                  · <em :class="['media-policy', { 'media-policy--restricted': downloadPoliciesByAssetId.get(media.id) !== 'ALLOW' }]">
                    {{ t(`download.settings.policies.${downloadPoliciesByAssetId.get(media.id)}`) }}
                  </em>
                </template>
              </p>
            </div>
            <div v-if="media.status === 'READY'" class="compact-media-list__actions">
              <md-icon-button
                v-if="canPreviewMediaImage(media)"
                type="button"
                class="compact-media-list__action-btn"
                :data-testid="`review-media-preview-${media.id}`"
                :aria-label="t(`${INSPECTOR}.media.preview`)"
                :title="t(`${INSPECTOR}.media.preview`)"
                @click="previewMediaImage(media)"
              >
                <UIcon name="i-lucide-eye" class="size-4" />
              </md-icon-button>
              <md-icon-button
                type="button"
                class="compact-media-list__action-btn"
                :data-testid="`review-media-download-${media.id}`"
                :aria-label="t(`${INSPECTOR}.media.download`)"
                :title="t(`${INSPECTOR}.media.download`)"
                :disabled="isDownloading(media.id) || undefined"
                @click="downloadMediaAsset(media.id, detail.id)"
              >
                <UIcon :name="isDownloading(media.id) ? 'i-lucide-loader-circle' : 'i-lucide-download'" :class="['size-4', { 'animate-spin': isDownloading(media.id) }]" />
              </md-icon-button>
            </div>
          </li>
        </ul>

        <div v-if="hasCollapsibleMedia" class="mt-2 flex justify-center">
          <md-text-button class="media-collapse-toggle" @click="mediaExpanded = !mediaExpanded">
            <UIcon slot="icon" :name="mediaExpanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-3.5" />
            {{ mediaExpanded ? t(`${INSPECTOR}.media.collapse`) : t(`${INSPECTOR}.media.expandAll`, { count: filteredMedia.length }) }}
          </md-text-button>
        </div>
      </template>
      <ReviewEmptyState
        v-else-if="!gameDeliverableInfo.hasAny"
        data-testid="review-media-empty"
        icon="i-lucide-folder-open"
        :message="t(`${INSPECTOR}.media.empty`)"
      />
    </div>

    <div
      v-show="activeTab === 'history'"
      :id="historyPanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="historyPanelIds.tabId"
      class="inspector-pane ui-pane-in"
    >
      <ReviewInspectorTimeline :events="detail.history" test-prefix="review-event-" :empty-message="t(`${INSPECTOR}.history.empty`)">
        <template #action="{ event }">
          <span v-if="event.revision" class="timeline__target">{{ t(`${INSPECTOR}.history.revision`) }}</span>
          {{ translated(`${INSPECTOR}.history.actions.${event.action}`, event.action) }}
        </template>
        <template #default="{ event }">
          <p>
            {{ event.reviewerName || t(`${INSPECTOR}.history.reviewerFallback`, { id: event.reviewerId }) }}
            <template v-if="eventTransition(event)">
              · {{ eventTransition(event) }}
            </template>
          </p>
          <p v-if="eventReasonCode(event) || event.reason" class="timeline__reason">
            {{ [eventReasonCode(event), event.reason].filter(Boolean).join('：') }}
          </p>
          <p v-if="event.internalNote" class="timeline__internal">
            {{ t(`${INSPECTOR}.history.internal`, { note: event.internalNote }) }}
          </p>
        </template>
      </ReviewInspectorTimeline>
    </div>
  </ReviewInspectorPanel>
</template>

<style scoped>
.risk-banner article {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--md-sys-shape-large);
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.risk-banner .review-check--info {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.risk-banner strong {
  display: block;
  font-size: 12.5px;
  font-weight: 700;
}

.risk-banner p {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
}

.inspector-queue-pill {
  justify-self: start;
  border-radius: 9999px;
  padding: 2px 10px;
  background: var(--md-custom-color-warning-container);
  color: var(--md-custom-color-on-warning-container);
  font-size: 11px;
  font-weight: 600;
}

.inspector-pane {
  min-width: 0;
  margin-top: 1px;
}

.inspector-section {
  min-width: 0;
}

.inspector-section + .inspector-section {
  margin-top: 14px;
}

.inspector-section--divided {
  margin-top: 16px;
}

.inspector-hint {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  line-height: 1.5;
}

.material-field {
  width: 100%;
}

.work-cover__empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
}

.work-summary {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-line;
}

.work-summary--empty {
  font-style: italic;
}

.prop-pills {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.work-cover__empty + .prop-list,
.work-summary + .prop-list {
  margin-block-start: var(--inspector-gap);
}

.inspector-note {
  display: grid;
  gap: 2px;
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
  font-size: 12px;
}

.inspector-note span {
  color: var(--md-sys-color-on-surface-variant);
}

.inspector-note--error {
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.prop-jump-btn {
  min-width: 0;
  --md-text-button-container-height: 24px;
  --md-text-button-leading-space: 7px;
  --md-text-button-trailing-space: 7px;
  --md-text-button-with-trailing-icon-leading-space: 7px;
  --md-text-button-with-trailing-icon-trailing-space: 6px;
  --md-text-button-label-text-size: 11px;
  --md-text-button-label-text-weight: 700;
}

.media-section-heading {
  margin: 14px 0 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
}

.media-role-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  --md-filter-chip-container-height: 28px;
  --md-filter-chip-container-shape: 9999px;
  --md-filter-chip-label-text-size: 11.5px;
}

.media-collapse-toggle {
  width: 100%;
  --md-text-button-container-height: 34px;
  --md-text-button-label-text-size: 12px;
}

.compact-media-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.compact-media-list li {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.compact-media-list__icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.compact-media-list__title,
.compact-media-list__meta {
  display: block;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compact-media-list__title {
  color: var(--md-sys-color-on-surface);
  font-size: 12px;
  font-weight: 600;
}

.compact-media-list__meta {
  margin-top: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.compact-media-list__meta em {
  font-style: normal;
}

.compact-media-list__actions {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.compact-media-list__action-btn {
  --md-icon-button-state-layer-height: 32px;
  --md-icon-button-state-layer-width: 32px;
}

.media-status--error {
  color: var(--md-sys-color-error);
  font-weight: 700;
}

.media-policy {
  color: var(--md-sys-color-on-surface-variant);
}

.media-policy--restricted {
  color: var(--md-sys-color-primary);
  font-weight: 600;
}

.timeline__internal {
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--md-sys-color-surface-container);
}

.timeline__target {
  margin-right: 4px;
  border-radius: 9999px;
  padding: 0 6px;
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
  font-size: 10px;
  font-weight: 600;
}
</style>
