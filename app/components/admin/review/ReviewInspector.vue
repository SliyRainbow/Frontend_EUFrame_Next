<script setup lang="ts">
/**
 * 审核台右栏：作品信息（封面、标题、简介、分类与标签）、分集、作者、稿件属性、自动检查、引用的文件、内部备注与审核历史。
 * 作品信息与稿件属性跟着左栏正在看的版本走（修订稿或线上版本）。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import VideoEpisodeList from '../../content/detail/VideoEpisodeList.vue'
import type { ArticleTaxonomyTerm, ContentArticleDetail } from '../../../features/content/model/content-article'
import type { ContentReviewDetail, ReviewEvent, ReviewMediaItem } from '../../../features/content/model/content-review'
import type { VideoEpisodeDTO } from '../../../features/content/model/video-detail'
import { mapContentArticleToVideoDetail } from '../../../features/content/presentation/content-video-detail'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { formatFileSize } from '../../../utils/file-size'

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  /** 左栏正在看的版本 */
  article: ContentArticleDetail
  /** 内部审核备注：随通过、驳回、下架、删除一起记进审核历史，作者看不到 */
  note: string
  /** 审核员修订时隐藏备注：修订有自己的说明 */
  editing?: boolean
}>(), { editing: false })

const emit = defineEmits<{ 'update:note': [note: string] }>()
/** 视频放哪一集：播放器在左栏 */
const episode = defineModel<number>('episode', { default: 0 })

const INSPECTOR = 'admin.content.review.inspector'
const { t, te, locale } = useI18n()

/** 视频、音乐的左栏是播放器，封面放在这里看 */
const showsCover = computed(() => props.article.type === 'VIDEO' || props.article.type === 'MUSIC')
const coverNote = computed(() => props.article.cover
  ? t(`${INSPECTOR}.work.coverUnavailable`, { id: props.article.cover.id })
  : t(`${INSPECTOR}.work.coverEmpty`))
/** 只有一集时不用切换，不列 */
const episodes = computed<VideoEpisodeDTO[]>(() => props.article.content.kind === 'VIDEO' && props.article.content.episodes.length > 1
  ? mapContentArticleToVideoDetail(props.article).episodes.map((item, index) => ({ ...item, active: index === episode.value }))
  : [])
const authorName = computed(() => props.detail.author.nickname || props.detail.author.username)
const avatarFailed = ref(false)
/** 与前台作者卡片同一个来源（作品视图里的作者头像）；没有或加载失败时显示名字首字 */
const authorAvatar = computed(() => avatarFailed.value ? '' : safeImageUrl(props.detail.current.author?.avatarUrl))
watch(() => props.detail.id, () => { avatarFailed.value = false })
const checks = computed(() => props.detail.riskFlags.map((code) => {
  const key = `${INSPECTOR}.risk.${code}`
  // 后端可以新增检查代码，前端没有对应文案时回落到带代码的通用提示，而不是显示空白
  return te(`${key}.title`)
    ? { code, title: t(`${key}.title`), description: t(`${key}.description`) }
    : { code, title: t(`${INSPECTOR}.risk.unknownTitle`), description: t(`${INSPECTOR}.risk.unknownDescription`, { code }) }
}))
const basics = computed(() => [
  { key: 'type', value: t(`creator.types.${props.detail.type}.label`) },
  { key: 'status', value: t(`creator.status.${props.detail.status}`) },
  { key: 'visibility', value: t(`creator.visibility.${props.article.visibility}`) },
  { key: 'rating', value: t(`creator.rating.${props.article.rating}`) },
  { key: 'createdAt', value: formatDate(props.detail.createdAt) },
  { key: 'updatedAt', value: formatDate(props.detail.updatedAt) },
  { key: 'publishedAt', value: formatDate(props.detail.publishedAt) }
])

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

/** 审核员修订的原因分类是固定的，不重复显示 */
function eventReasonCode(event: ReviewEvent): string {
  if (!event.reasonCode || event.action === 'REVISE') return ''
  return translated(`admin.content.review.reasonDialog.codes.${event.reasonCode}`, event.reasonCode)
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
</script>

<template>
  <aside class="review-inspector" data-testid="review-inspector">
    <section class="inspector-section" data-testid="review-work-info">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.work.eyebrow`) }}</p>
      <figure v-if="showsCover" data-testid="review-cover-thumb" :class="['work-cover', { 'work-cover--square': article.type === 'MUSIC' }]">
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
    </section>
    <md-divider />

    <template v-if="episodes.length">
      <section class="inspector-section" data-testid="review-episodes">
        <VideoEpisodeList :episodes="episodes" @episode-select="selectEpisode" />
      </section>
      <md-divider />
    </template>

    <section class="inspector-section">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.author.eyebrow`) }}</p>
      <div class="author-row">
        <div class="author-avatar">
          <img v-if="authorAvatar" loading="lazy" decoding="async" data-testid="review-author-avatar" :src="authorAvatar" alt="" @error="avatarFailed = true">
          <template v-else>{{ authorName.slice(0, 1).toUpperCase() }}</template>
        </div>
        <div>
          <strong>{{ authorName }}</strong>
          <span>@{{ detail.author.username }} · ID {{ detail.author.id }}</span>
        </div>
      </div>
      <dl class="metric-list">
        <div><dt>{{ t(`${INSPECTOR}.author.submissions`) }}</dt><dd>{{ detail.author.submissionCount }}</dd></div>
        <div><dt>{{ t(`${INSPECTOR}.author.rejected`) }}</dt><dd>{{ detail.author.rejectedCount }}</dd></div>
      </dl>
    </section>
    <md-divider />

    <section class="inspector-section">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.basics.eyebrow`) }}</p>
      <dl class="definition-list">
        <div v-for="item in basics" :key="item.key"><dt>{{ t(`${INSPECTOR}.basics.${item.key}`) }}</dt><dd>{{ item.value }}</dd></div>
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
    <md-divider />

    <section class="inspector-section">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.checks.eyebrow`) }}</p>
      <div v-if="checks.length" class="content-checks">
        <article v-for="check in checks" :key="check.code" :data-testid="`review-check-${check.code}`">
          <UIcon name="i-lucide-triangle-alert" /><div><strong>{{ check.title }}</strong><p>{{ check.description }}</p></div>
        </article>
      </div>
      <div v-else class="content-checks content-checks--ok">
        <article>
          <UIcon name="i-lucide-circle-check" />
          <div><strong>{{ t(`${INSPECTOR}.checks.okTitle`) }}</strong><p>{{ t(`${INSPECTOR}.checks.okDescription`) }}</p></div>
        </article>
      </div>
    </section>
    <md-divider />

    <section class="inspector-section">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.media.eyebrow`) }} <span class="section-count">{{ detail.media.length }}</span></p>
      <p class="inspector-hint">{{ t(`${INSPECTOR}.media.hint`) }}</p>
      <ul v-if="detail.media.length" class="compact-media-list">
        <li v-for="media in detail.media" :key="`${media.role}-${media.id}`">
          <UIcon :name="mediaIcon(media)" />
          <div>
            <a :href="media.previewUrl" target="_blank" rel="noopener noreferrer">{{ mediaName(media) }}</a>
            <span>
              <!-- 老站迁来的文件没记大小（库里是 0）：不写「0 B」 -->
              {{ translated(`${INSPECTOR}.roles.${media.role}`, media.role) }}<template v-if="media.byteSize"> · {{ formatFileSize(media.byteSize) }}</template>
              · <em :class="{ 'media-status--error': media.status !== 'READY' }">{{ translated(`${INSPECTOR}.mediaStatus.${media.status}`, media.status) }}</em>
            </span>
          </div>
        </li>
      </ul>
      <p v-else class="inspector-hint">{{ t(`${INSPECTOR}.media.empty`) }}</p>
    </section>
    <md-divider />

    <section v-if="!editing" class="inspector-section">
      <md-outlined-text-field
        class="material-field" data-testid="review-internal-note" type="textarea" :label="t(`${INSPECTOR}.note.label`)" :rows="4"
        :value="note" :maxlength="1000" :supporting-text="t(`${INSPECTOR}.note.hint`)" @input="emit('update:note', valueFromEvent($event))"
      />
    </section>
    <md-divider v-if="!editing" />

    <section class="inspector-section">
      <p class="review-eyebrow">{{ t(`${INSPECTOR}.history.eyebrow`) }}</p>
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
            <p v-if="event.internalNote">{{ t(`${INSPECTOR}.history.internal`, { note: event.internalNote }) }}</p>
          </div>
        </li>
      </ol>
      <p v-else class="inspector-hint">{{ t(`${INSPECTOR}.history.empty`) }}</p>
    </section>
  </aside>
</template>

<style scoped>
.review-inspector { background:var(--md-sys-color-surface); }
.inspector-section { padding:24px; }
.review-eyebrow { margin:0; color:var(--md-sys-color-primary); font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
.section-count { color:var(--md-sys-color-on-surface-variant); font-weight:500; letter-spacing:0; }
.inspector-hint { margin-top:6px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.material-field { width:100%; }
.work-cover { margin:14px 0 0; overflow:hidden; border-radius:var(--md-sys-shape-medium,12px); background:var(--md-sys-color-surface-container-highest); }
.work-cover--square { max-width:200px; }
.work-cover a,.work-cover img { display:block; width:100%; }
.work-cover img,.work-cover__empty { aspect-ratio:16/9; object-fit:contain; }
.work-cover--square img,.work-cover--square .work-cover__empty { aspect-ratio:1; }
.work-cover__empty { display:flex; align-items:center; justify-content:center; flex-direction:column; gap:6px; padding:12px; color:var(--md-sys-color-on-surface-variant); font-size:12px; text-align:center; }
.work-cover__empty svg { width:22px; height:22px; }
.work-title { margin:14px 0 0; font-size:17px; font-weight:700; line-height:1.4; overflow-wrap:anywhere; }
.work-summary { margin-top:8px; color:var(--md-sys-color-on-surface-variant); font-size:13px; line-height:1.6; white-space:pre-line; }
.work-summary--empty { font-style:italic; }
.work-labels { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.work-chip { display:inline-flex; align-items:center; border-radius:9999px; padding:1px 8px; color:var(--md-sys-color-on-surface-variant); background:var(--md-sys-color-surface-container-high); font-size:11px; font-weight:500; }
.work-chip--strong { color:var(--md-sys-color-on-secondary-container); background:var(--md-sys-color-secondary-container); }
.author-row { display:flex; align-items:center; gap:12px; margin-top:16px; }
.author-avatar { display:grid; width:44px; height:44px; flex:none; place-items:center; overflow:hidden; border-radius:50%; color:var(--md-sys-color-on-primary-container); background:var(--md-sys-color-primary-container); font-weight:700; }
.author-avatar img { width:100%; height:100%; object-fit:cover; }
.author-row strong,.author-row span { display:block; }
.author-row span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.metric-list { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:16px 0 0; }
.metric-list div { padding:12px; border-radius:var(--md-sys-shape-medium,12px); background:var(--md-sys-color-surface-container-low); }
.metric-list dt { color:var(--md-sys-color-on-surface-variant); font-size:11px; }
.metric-list dd { margin:4px 0 0; font-size:22px; font-weight:600; }
.definition-list { display:grid; gap:12px; margin:16px 0 0; }
.definition-list div { display:flex; justify-content:space-between; gap:16px; font-size:13px; }
.definition-list dt { color:var(--md-sys-color-on-surface-variant); }
.definition-list dd { margin:0; text-align:right; font-weight:600; }
.inspector-note { display:grid; gap:2px; margin-top:14px; padding:10px 12px; border-radius:var(--md-sys-shape-medium,12px); background:var(--md-sys-color-surface-container-low); font-size:12px; }
.inspector-note span { color:var(--md-sys-color-on-surface-variant); }
.inspector-note--error { color:var(--md-sys-color-on-error-container); background:var(--md-sys-color-error-container); }
.content-checks { display:grid; gap:8px; margin-top:14px; }
.content-checks article { display:flex; align-items:flex-start; gap:10px; padding:12px; border-radius:var(--md-sys-shape-medium,12px); color:var(--md-sys-color-on-error-container); background:var(--md-sys-color-error-container); }
.content-checks article > svg { width:18px; height:18px; flex:none; margin-top:1px; }
.content-checks strong { display:block; font-size:12px; }
.content-checks p { margin:4px 0 0; font-size:11px; line-height:1.5; }
.content-checks--ok article { color:var(--md-sys-color-on-secondary-container); background:var(--md-sys-color-secondary-container); }
.compact-media-list { display:grid; gap:10px; margin-top:14px; }
.compact-media-list li { display:flex; min-width:0; align-items:flex-start; gap:10px; }
.compact-media-list li > svg { width:18px; height:18px; flex:none; margin-top:1px; color:var(--md-sys-color-primary); }
.compact-media-list li > div { min-width:0; }
.compact-media-list a,.compact-media-list span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.compact-media-list a { color:var(--md-sys-color-on-surface); font-size:12px; font-weight:600; }
.compact-media-list a:hover { color:var(--md-sys-color-primary); }
.compact-media-list span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:10px; }
.compact-media-list em { font-style:normal; }
.media-status--error { color:var(--md-sys-color-error); font-weight:600; }
.timeline { margin-top:16px; }
.timeline li { position:relative; margin-left:5px; padding:0 0 20px 18px; border-left:1px solid var(--md-sys-color-outline-variant); }
.timeline__dot { position:absolute; top:4px; left:-5px; width:9px; height:9px; border-radius:50%; background:var(--md-sys-color-primary); }
.timeline__content > div { display:flex; justify-content:space-between; gap:12px; font-size:12px; }
.timeline time { color:var(--md-sys-color-on-surface-variant); font-size:10px; white-space:nowrap; }
.timeline p { margin:6px 0 0; color:var(--md-sys-color-on-surface-variant); font-size:11px; line-height:1.5; }
.timeline .timeline__reason { color:var(--md-sys-color-error); }
.timeline__target { margin-right:4px; border-radius:9999px; padding:0 6px; color:var(--md-sys-color-on-tertiary-container); background:var(--md-sys-color-tertiary-container); font-size:10px; font-weight:600; }
</style>
