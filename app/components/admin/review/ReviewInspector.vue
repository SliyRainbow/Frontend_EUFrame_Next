<script setup lang="ts">
/**
 * 审核工作台右侧检查栏：采用卡片分层结构统一承载自动检查、全类型作品封面与规格参数、
 * 多集选集、作者/发布账号档案、内部审核备注、引用文件（角色筛选 + 折叠）及审核历史。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import VideoEpisodeList from '../../content/detail/VideoEpisodeList.vue'
import type { ArticleTaxonomyTerm, ContentArticleDetail } from '../../../features/content/model/content-article'
import type { ContentReviewDetail, ReviewEvent, ReviewMediaItem } from '../../../features/content/model/content-review'
import { GAME_PLATFORMS } from '../../../features/content/model/game'
import type { VideoEpisodeDTO } from '../../../features/content/model/video-detail'
import { mapContentArticleToVideoDetail } from '../../../features/content/presentation/content-video-detail'
import { safeImageUrl } from '../../../utils/safe-url'
import { formatFileSize } from '../../../utils/file-size'

interface InspectorSpecItem {
  key: string
  label: string
  value: string
  muted?: boolean
}

const MEDIA_COLLAPSE_LIMIT = 6

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  /** 左栏当前正在预览的作品版本 */
  article: ContentArticleDetail
  /** 内部审核备注：随审核动作写入审计历史，仅审核团队可见 */
  note: string
  /** 审核员进入修订模式时隐藏备注输入 */
  editing?: boolean
}>(), { editing: false })

const emit = defineEmits<{ 'update:note': [note: string] }>()
const episode = defineModel<number>('episode', { default: 0 })

const INSPECTOR = 'admin.content.review.inspector'
const { t, te, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))

const coverNote = computed(() => props.article.cover
  ? t(`${INSPECTOR}.work.coverUnavailable`, { id: props.article.cover.id })
  : t(`${INSPECTOR}.work.coverEmpty`))
const episodes = computed<VideoEpisodeDTO[]>(() => props.article.content.kind === 'VIDEO' && props.article.content.episodes.length > 1
  ? mapContentArticleToVideoDetail(props.article).episodes.map((item, index) => ({ ...item, active: index === episode.value }))
  : [])
const authorName = computed(() => props.detail.author.nickname || props.detail.author.username)
const avatarFailed = ref(false)
const authorAvatar = computed(() => avatarFailed.value ? '' : safeImageUrl(props.detail.current.author?.avatarUrl))

/** 游戏支持平台徽章（从版本安装包与网盘链接聚合去重） */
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

/** 按内容类型聚合作品级规格参数（开发团队/引擎/首发日期、小说章数/字数、音乐专辑、图集排版等） */
const typeSpecs = computed<InspectorSpecItem[]>(() => {
  const content = props.article.content
  const unset = t(`${INSPECTOR}.specs.unset`)
  switch (content.kind) {
    case 'GAME': {
      const versions = [...new Set(content.releases.map(item => item.versionName.trim()).filter(Boolean))]
      const developer = content.developer.trim()
      const engine = content.engine.trim()
      const items: InspectorSpecItem[] = [
        { key: 'developer', label: t(`${INSPECTOR}.specs.developer`), value: developer || unset, muted: !developer },
        { key: 'engine', label: t(`${INSPECTOR}.specs.engine`), value: engine || unset, muted: !engine },
        { key: 'releaseDate', label: t(`${INSPECTOR}.specs.releaseDate`), value: content.releaseDate || unset, muted: !content.releaseDate },
        { key: 'releaseCount', label: t(`${INSPECTOR}.specs.releaseCount`), value: t(`${INSPECTOR}.specs.releaseCountValue`, { count: content.releases.length }) }
      ]
      if (versions.length) {
        items.push({ key: 'versions', label: t(`${INSPECTOR}.specs.versions`), value: versions.join('、') })
      }
      return items
    }
    case 'LITERATURE': {
      const words = content.wordCount || content.chapters.reduce((sum, chapter) => sum + (chapter.wordCount || 0), 0)
      const minutes = content.readingMinutes || (words > 0 ? Math.max(1, Math.ceil(words / 500)) : 0)
      const ebookPolicy = props.article.downloads?.ebookPolicy ?? 'ALLOW'
      const items: InspectorSpecItem[] = [
        { key: 'chapters', label: t(`${INSPECTOR}.specs.chapters`), value: t(`${INSPECTOR}.specs.chapterCountValue`, { count: content.chapters.length }) },
        { key: 'wordCount', label: t(`${INSPECTOR}.specs.wordCount`), value: t(`${INSPECTOR}.specs.wordCountValue`, { count: numberFormat.value.format(words) }) }
      ]
      if (minutes > 0) {
        items.push({ key: 'readingMinutes', label: t(`${INSPECTOR}.specs.readingTime`), value: t(`${INSPECTOR}.specs.readingMinutesValue`, { minutes }) })
      }
      items.push({ key: 'ebookPolicy', label: t(`${INSPECTOR}.specs.ebookPolicy`), value: t(`download.settings.policies.${ebookPolicy}`) })
      return items
    }
    case 'MUSIC': {
      const items: InspectorSpecItem[] = [
        { key: 'tracks', label: t(`${INSPECTOR}.specs.tracks`), value: t(`${INSPECTOR}.specs.trackCountValue`, { count: content.tracks.length }) }
      ]
      if (content.albumTitle.trim()) {
        items.unshift({ key: 'albumTitle', label: t(`${INSPECTOR}.specs.albumTitle`), value: content.albumTitle.trim() })
      }
      if (content.albumArtist.trim()) {
        items.push({ key: 'albumArtist', label: t(`${INSPECTOR}.specs.albumArtist`), value: content.albumArtist.trim() })
      }
      if (content.releaseDate) {
        items.push({ key: 'musicReleaseDate', label: t(`${INSPECTOR}.specs.musicReleaseDate`), value: content.releaseDate })
      }
      return items
    }
    case 'GALLERY':
      return [
        { key: 'images', label: t(`${INSPECTOR}.specs.images`), value: t(`${INSPECTOR}.specs.imageCountValue`, { count: content.images.length }) },
        { key: 'layoutStyle', label: t(`${INSPECTOR}.specs.layoutStyle`), value: translated(`${INSPECTOR}.specs.layouts.${content.layoutStyle}`, content.layoutStyle) }
      ]
    case 'VIDEO':
      return [
        { key: 'episodes', label: t(`${INSPECTOR}.specs.episodes`), value: t(`${INSPECTOR}.specs.episodeCountValue`, { count: content.episodes.length }) }
      ]
    default:
      return []
  }
})

/** 引用文件筛选与展开状态 */
const activeMediaRole = ref<string>('ALL')
const mediaExpanded = ref(false)

watch(() => props.detail.id, () => {
  avatarFailed.value = false
  activeMediaRole.value = 'ALL'
  mediaExpanded.value = false
})

const checks = computed(() => props.detail.riskFlags.map((code) => {
  const key = `${INSPECTOR}.risk.${code}`
  return te(`${key}.title`)
    ? { code, title: t(`${key}.title`), description: t(`${key}.description`) }
    : { code, title: t(`${INSPECTOR}.risk.unknownTitle`), description: t(`${INSPECTOR}.risk.unknownDescription`, { code }) }
}))

const basics = computed(() => [
  { key: 'type', value: t(`creator.types.${props.detail.type}.label`) },
  { key: 'visibility', value: t(`creator.visibility.${props.article.visibility}`) },
  { key: 'rating', value: t(`creator.rating.${props.article.rating}`) },
  { key: 'createdAt', value: formatDate(props.detail.createdAt) },
  { key: 'updatedAt', value: formatDate(props.detail.updatedAt) },
  { key: 'publishedAt', value: formatDate(props.detail.publishedAt) }
])

/** 异常状态文件优先置顶，确保审核员无需翻页即可发现未就绪或已隔离素材 */
const sortedMedia = computed(() => [...props.detail.media].sort((a, b) => {
  const aAbnormal = a.status !== 'READY' ? 0 : 1
  const bAbnormal = b.status !== 'READY' ? 0 : 1
  return aAbnormal - bAbnormal
}))

const mediaRoleGroups = computed(() => {
  const counts = new Map<string, number>()
  for (const item of props.detail.media) {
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

function termName(term: ArticleTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.termNameZh : term.termNameEn || term.termNameZh
}

function selectEpisode(item: VideoEpisodeDTO) {
  const index = episodes.value.indexOf(item)
  if (index >= 0) episode.value = index
}

function translated(key: string, fallback: string): string {
  return te(key) ? t(key) : fallback
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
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

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <aside class="review-inspector" data-testid="review-inspector">
    <!-- 自动检查卡片 -->
    <section class="inspector-card">
      <header class="inspector-card__header">
        <UIcon :name="checks.length ? 'i-lucide-triangle-alert' : 'i-lucide-shield-check'" class="size-4" :class="checks.length ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-custom-color-success)]'" />
        <h4>{{ t(`${INSPECTOR}.checks.eyebrow`) }}</h4>
      </header>
      <div v-if="checks.length" class="content-checks">
        <article v-for="check in checks" :key="check.code" :data-testid="`review-check-${check.code}`">
          <UIcon name="i-lucide-triangle-alert" />
          <div><strong>{{ check.title }}</strong><p>{{ check.description }}</p></div>
        </article>
      </div>
      <div v-else class="content-checks content-checks--ok">
        <article>
          <UIcon name="i-lucide-circle-check" />
          <div><strong>{{ t(`${INSPECTOR}.checks.okTitle`) }}</strong><p>{{ t(`${INSPECTOR}.checks.okDescription`) }}</p></div>
        </article>
      </div>
    </section>

    <!-- 作品概览、全类型封面、类型规格与稿件属性卡片 -->
    <section class="inspector-card" data-testid="review-work-info">
      <header class="inspector-card__header">
        <UIcon name="i-lucide-file-text" class="size-4 text-[var(--md-sys-color-primary)]" />
        <h4>{{ t(`${INSPECTOR}.work.eyebrow`) }}</h4>
      </header>

      <figure
        data-testid="review-cover-thumb"
        :class="[
          'work-cover',
          {
            'work-cover--square': article.type === 'MUSIC',
            'work-cover--book': article.type === 'LITERATURE'
          }
        ]"
      >
        <a v-if="article.cover?.url" :href="article.cover.url" target="_blank" rel="noopener noreferrer" :title="t(`${INSPECTOR}.work.cover`)">
          <img loading="lazy" decoding="async" :src="article.cover.url" :alt="t(`${INSPECTOR}.work.cover`)">
        </a>
        <span v-else class="work-cover__empty"><UIcon name="i-lucide-image-off" />{{ coverNote }}</span>
      </figure>

      <h3 class="work-title" data-testid="review-article-title">{{ article.title }}</h3>
      <p :class="['work-summary', { 'work-summary--empty': !article.summary }]">{{ article.summary || t(`${INSPECTOR}.work.summaryEmpty`) }}</p>

      <ul v-if="article.taxonomy.length || article.tags.length" class="work-labels">
        <li v-for="term in article.taxonomy" :key="term.termId" class="work-chip work-chip--strong">{{ termName(term) }}</li>
        <li v-for="tag in article.tags" :key="tag" class="work-chip">#{{ tag }}</li>
      </ul>

      <!-- 类型专属规格区块（游戏开发团队/引擎/首发日期/支持平台、文学章数/字数等） -->
      <div v-if="gamePlatforms.length || typeSpecs.length" class="specs-panel" data-testid="review-type-specs">
        <div v-if="gamePlatforms.length" class="specs-platforms">
          <span class="specs-platforms__label">{{ t(`${INSPECTOR}.specs.platforms`) }}</span>
          <ul class="specs-platforms__list">
            <li v-for="platform in gamePlatforms" :key="platform" class="work-chip work-chip--strong">{{ platform }}</li>
          </ul>
        </div>
        <dl v-if="typeSpecs.length" class="specs-grid">
          <div v-for="spec in typeSpecs" :key="spec.key">
            <dt>{{ spec.label }}</dt>
            <dd :class="{ 'specs-grid__muted': spec.muted }">{{ spec.value }}</dd>
          </div>
        </dl>
      </div>

      <dl class="basics-grid">
        <div v-for="item in basics" :key="item.key">
          <dt>{{ t(`${INSPECTOR}.basics.${item.key}`) }}</dt>
          <dd>{{ item.value }}</dd>
        </div>
      </dl>

      <p v-if="detail.status === 'REJECTED' && detail.rejectionReason" class="inspector-note inspector-note--error">
        {{ t(`${INSPECTOR}.basics.rejectionReason`, { reason: detail.rejectionReason }) }}
      </p>
      <div v-if="detail.revision" class="inspector-note" data-testid="review-inspector-revision">
        <strong>{{ t(`${INSPECTOR}.revision.${detail.revision.status}`) }}</strong>
        <span>{{ t(`${INSPECTOR}.revision.updatedAt`, { date: formatDate(detail.revision.updatedAt) }) }}</span>
        <span v-if="detail.revision.submittedAt">{{ t(`${INSPECTOR}.revision.submittedAt`, { date: formatDate(detail.revision.submittedAt) }) }}</span>
        <span v-if="detail.revision.rejectionReason">{{ t(`${INSPECTOR}.basics.rejectionReason`, { reason: detail.revision.rejectionReason }) }}</span>
      </div>
    </section>

    <!-- 多集视频选集 -->
    <section v-if="episodes.length" class="inspector-card" data-testid="review-episodes">
      <VideoEpisodeList :episodes="episodes" @episode-select="selectEpisode" />
    </section>

    <!-- 作者 / 发布账号档案卡片（游戏作品明确标注为社区发布账号，与上方「开发团队」区分） -->
    <section class="inspector-card">
      <header class="inspector-card__header">
        <UIcon name="i-lucide-user-round" class="size-4 text-[var(--md-sys-color-primary)]" />
        <h4>{{ t(`${INSPECTOR}.author.${detail.type === 'GAME' ? 'publisherEyebrow' : 'eyebrow'}`) }}</h4>
      </header>
      <NuxtLink :to="`/admin/users/${detail.author.id}`" target="_blank" class="author-row group">
        <div class="author-avatar">
          <img v-if="authorAvatar" loading="lazy" decoding="async" data-testid="review-author-avatar" :src="authorAvatar" alt="" @error="avatarFailed = true">
          <template v-else>{{ authorName.slice(0, 1).toUpperCase() }}</template>
        </div>
        <div class="min-w-0 flex-1">
          <strong class="truncate transition-colors group-hover:text-[var(--md-sys-color-primary)]">{{ authorName }}</strong>
          <span class="truncate">@{{ detail.author.username }} · ID {{ detail.author.id }}</span>
        </div>
        <UIcon name="i-lucide-arrow-up-right" class="size-4 shrink-0 text-[var(--md-sys-color-outline)] transition-colors group-hover:text-[var(--md-sys-color-primary)]" />
      </NuxtLink>
      <dl class="metric-pills">
        <div>
          <dt>{{ t(`${INSPECTOR}.author.submissions`) }}</dt>
          <dd>{{ detail.author.submissionCount }}</dd>
        </div>
        <div>
          <dt>{{ t(`${INSPECTOR}.author.rejected`) }}</dt>
          <dd :class="{ 'text-[var(--md-sys-color-error)]': detail.author.rejectedCount > 0 }">{{ detail.author.rejectedCount }}</dd>
        </div>
      </dl>
    </section>

    <!-- 内部审核备注（提升至引用文件与历史之前，贴近审核操作） -->
    <section v-if="!editing" class="inspector-card">
      <header class="inspector-card__header mb-2.5">
        <UIcon name="i-lucide-notebook-pen" class="size-4 text-[var(--md-sys-color-primary)]" />
        <h4>{{ t(`${INSPECTOR}.note.label`) }}</h4>
      </header>
      <md-outlined-text-field
        class="material-field" data-testid="review-internal-note" type="textarea" :aria-label="t(`${INSPECTOR}.note.label`)" :rows="3"
        :value="note" :maxlength="1000" :placeholder="t(`${INSPECTOR}.note.hint`)" @input="emit('update:note', valueFromEvent($event))"
      />
    </section>

    <!-- 引用文件卡片（支持按用途筛选 + 默认折叠防爆屏） -->
    <section class="inspector-card">
      <header class="inspector-card__header">
        <UIcon name="i-lucide-folder-open" class="size-4 text-[var(--md-sys-color-primary)]" />
        <h4>{{ t(`${INSPECTOR}.media.eyebrow`) }}</h4>
        <span class="section-count">{{ detail.media.length }}</span>
      </header>
      <p class="inspector-hint">{{ t(`${INSPECTOR}.media.hint`) }}</p>

      <md-chip-set v-if="mediaRoleGroups.length > 1" class="media-role-pills">
        <md-filter-chip
          :label="`${t(`${INSPECTOR}.media.allRoles`)} ${detail.media.length}`"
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
            <div class="compact-media-list__icon"><UIcon :name="mediaIcon(media)" class="size-4" /></div>
            <div class="min-w-0 flex-1">
              <a class="compact-media-list__link" :href="media.previewUrl" target="_blank" rel="noopener noreferrer">{{ mediaName(media) }}</a>
              <p class="compact-media-list__meta">
                <!-- 历史迁移文件字节数为 0 时省略大小展示 -->
                {{ translated(`${INSPECTOR}.roles.${media.role}`, media.role) }}<template v-if="media.byteSize"> · {{ formatFileSize(media.byteSize) }}</template>
                · <em :class="{ 'media-status--error': media.status !== 'READY' }">{{ translated(`${INSPECTOR}.mediaStatus.${media.status}`, media.status) }}</em>
                <template v-if="downloadPoliciesByAssetId.get(media.id)">
                  · <em :class="['media-policy', { 'media-policy--restricted': downloadPoliciesByAssetId.get(media.id) !== 'ALLOW' }]">
                    {{ t(`download.settings.policies.${downloadPoliciesByAssetId.get(media.id)}`) }}
                  </em>
                </template>
              </p>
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
      <p v-else class="inspector-hint">{{ t(`${INSPECTOR}.media.empty`) }}</p>
    </section>

    <!-- 审核历史卡片 -->
    <section class="inspector-card">
      <header class="inspector-card__header">
        <UIcon name="i-lucide-history" class="size-4 text-[var(--md-sys-color-primary)]" />
        <h4>{{ t(`${INSPECTOR}.history.eyebrow`) }}</h4>
      </header>
      <ol v-if="detail.history.length" class="timeline">
        <li v-for="event in detail.history" :key="event.id" :data-testid="`review-event-${event.id}`">
          <span class="timeline__dot" />
          <div class="timeline__content">
            <div>
              <strong>
                <span v-if="event.revision" class="timeline__target">{{ t(`${INSPECTOR}.history.revision`) }}</span>
                {{ translated(`${INSPECTOR}.history.actions.${event.action}`, event.action) }}
              </strong>
              <time>{{ formatDate(event.createdAt) }}</time>
            </div>
            <p>
              {{ event.reviewerName || t(`${INSPECTOR}.history.reviewerFallback`, { id: event.reviewerId }) }}
              <template v-if="eventTransition(event)"> · {{ eventTransition(event) }}</template>
            </p>
            <p v-if="eventReasonCode(event) || event.reason" class="timeline__reason">{{ [eventReasonCode(event), event.reason].filter(Boolean).join('：') }}</p>
            <p v-if="event.internalNote" class="timeline__internal">{{ t(`${INSPECTOR}.history.internal`, { note: event.internalNote }) }}</p>
          </div>
        </li>
      </ol>
      <p v-else class="inspector-hint">{{ t(`${INSPECTOR}.history.empty`) }}</p>
    </section>
  </aside>
</template>

<style scoped>
.review-inspector {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.inspector-card {
  padding: 18px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.inspector-card__header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.inspector-card__header h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.section-count {
  margin-left: auto;
  border-radius: 9999px;
  padding: 1px 8px;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.inspector-hint {
  margin: 6px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  line-height: 1.5;
}

.material-field {
  width: 100%;
}

.work-cover {
  margin: 12px 0 0;
  overflow: hidden;
  border-radius: var(--md-sys-shape-medium, 12px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
  background: var(--md-sys-color-surface-container);
}

.work-cover--square {
  max-width: 180px;
}

.work-cover--book {
  max-width: 156px;
}

.work-cover a,
.work-cover img {
  display: block;
  width: 100%;
}

.work-cover img,
.work-cover__empty {
  aspect-ratio: 16/9;
  object-fit: contain;
}

.work-cover--square img,
.work-cover--square .work-cover__empty {
  aspect-ratio: 1;
}

.work-cover--book img,
.work-cover--book .work-cover__empty {
  aspect-ratio: 3/4;
  object-fit: cover;
}

.work-cover__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  text-align: center;
}

.work-title {
  margin: 12px 0 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.work-summary {
  margin-top: 6px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12.5px;
  line-height: 1.6;
  white-space: pre-line;
}

.work-summary--empty {
  font-style: italic;
}

.work-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.work-chip {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 2px 8px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container);
  font-size: 11px;
  font-weight: 500;
}

.work-chip--strong {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-weight: 600;
}

.specs-panel {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: var(--md-sys-shape-medium, 12px);
  background: var(--md-sys-color-surface-container-low);
}

.specs-platforms {
  display: grid;
  gap: 6px;
}

.specs-platforms__label {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.specs-platforms__list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.specs-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin: 0;
}

.specs-grid div {
  min-width: 0;
}

.specs-grid dt {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.specs-grid dd {
  margin: 2px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.specs-grid .specs-grid__muted {
  color: var(--md-sys-color-outline);
  font-weight: 500;
}

.basics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  margin: 14px 0 0;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
}

.basics-grid div {
  min-width: 0;
}

.basics-grid dt {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.basics-grid dd {
  margin: 2px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.inspector-note {
  display: grid;
  gap: 2px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: var(--md-sys-shape-medium, 12px);
  background: var(--md-sys-color-surface-container-low);
  font-size: 12px;
}

.inspector-note span {
  color: var(--md-sys-color-on-surface-variant);
}

.inspector-note--error {
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.author-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.author-avatar {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 50%;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
  font-size: 14px;
  font-weight: 700;
}

.author-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.author-row strong,
.author-row span {
  display: block;
}

.author-row strong {
  font-size: 13.5px;
}

.author-row span {
  margin-top: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
}

.metric-pills {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 12px 0 0;
}

.metric-pills div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-low);
}

.metric-pills dt {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
}

.metric-pills dd {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.content-checks {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.content-checks article {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.content-checks article > svg {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.content-checks strong {
  display: block;
  font-size: 12px;
}

.content-checks p {
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.45;
}

.content-checks--ok article {
  color: var(--md-sys-color-on-secondary-container);
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 65%, transparent);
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
  background: var(--md-sys-color-surface-container-low);
}

.compact-media-list__icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

.compact-media-list__link,
.compact-media-list__meta {
  display: block;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compact-media-list__link {
  border-radius: 6px;
  padding: 1px 4px;
  margin-left: -4px;
  color: var(--md-sys-color-on-surface);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 150ms ease, color 150ms ease;
}

.compact-media-list__link:hover {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-primary);
}

.compact-media-list__meta {
  margin-top: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.compact-media-list__meta em {
  font-style: normal;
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

.timeline {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.timeline li {
  position: relative;
  margin-left: 5px;
  padding: 0 0 16px 16px;
  border-left: 1px solid var(--md-sys-color-outline-variant);
}

.timeline li:last-child {
  padding-bottom: 0;
}

.timeline__dot {
  position: absolute;
  top: 4px;
  left: -4.5px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--md-sys-color-primary);
}

.timeline__content > div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.timeline time {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 10.5px;
  white-space: nowrap;
}

.timeline p {
  margin: 4px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  line-height: 1.5;
}

.timeline .timeline__reason {
  color: var(--md-sys-color-error);
}

.timeline__internal {
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--md-sys-color-surface-container-low);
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
