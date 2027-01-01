<script setup lang="ts">
/**
 * 审核工作台左栏作品预览：采用「顶部独立特色舞台 + 底部独立正文/作品介绍卡片」双段式一级结构。
 * 全品类作品封面统一归入右侧「作品信息」卡片；左栏顶部为每种内容类型独立呈现其核心媒介：
 * - 视频：视频播放器舞台
 * - 音乐：音乐与滚动歌词播放器舞台
 * - 图集：独立图集画廊舞台
 * - 游戏：独立「版本与下载资源核验」舞台（含安装包/网盘链接下载权限与展示媒体）
 * - 文学：独立「多章小说审阅台」舞台
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { createTablistIds } from '../../../composables/ui/useTablist'
import RichTextContent from '../../shared/RichTextContent.vue'
import ReviewEmptyState from './ReviewEmptyState.vue'
import { createNativeAudioAdapter, useAudioPlayer } from '../../../composables/music/useAudioPlayer'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'
import type { ContentArticleDetail } from '../../../features/content/model/article'
import { mapGalleryImages } from '../../../features/content/presentation/galleryDetail'
import { mapContentArticleToMusicDetail } from '../../../features/content/presentation/musicDetail'
import { mapContentArticleToVideoDetail, playerForEpisode } from '../../../features/content/presentation/videoDetail'

const GalleryImageCollection = defineAsyncComponent(() => import('../../content/detail/GalleryImageCollection.vue'))
const MusicPlayer = defineAsyncComponent(() => import('../../content/music/MusicPlayer.vue'))
const VideoPlayerPanel = defineAsyncComponent(() => import('../../content/detail/VideoPlayerPanel.vue'))
const ReviewGamePreview = defineAsyncComponent(() => import('./preview/ReviewGamePreview.vue'))
const ReviewLiteraturePreview = defineAsyncComponent(() => import('./preview/ReviewLiteraturePreview.vue'))
const ReviewVideoEpisodes = defineAsyncComponent(() => import('./preview/ReviewVideoEpisodes.vue'))

const props = withDefaults(defineProps<{
  article: ContentArticleDetail
  /** 线上基准版本：预览待审修订稿时用于小说章节差异标注与正文对照 */
  baseline?: ContentArticleDetail | null
}>(), { baseline: null })
const emit = defineEmits<{
  flagChapters: [chapters: string[]]
}>()
const episode = defineModel<number>('episode', { default: 0 })

const PREVIEW = 'admin.content.review.preview'
const PLAYER_MAX_HEIGHT = 'max(360px, calc(100vh - 260px))'
const { t } = useI18n()

const content = computed(() => props.article.content)

const video = computed(() => content.value.kind === 'VIDEO' ? mapContentArticleToVideoDetail(props.article) : null)
const videoEpisodes = computed(() => video.value?.episodes ?? [])
const episodeTabsPrefix = `review-video-episodes-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const activeEpisodeIds = computed(() => {
  const safeIdx = Math.min(Math.max(0, episode.value), Math.max(0, videoEpisodes.value.length - 1))
  return createTablistIds(episodeTabsPrefix, safeIdx)
})
const videoEpisode = computed(() => content.value.kind === 'VIDEO' ? content.value.episodes[episode.value] ?? null : null)
const videoPlayer = computed(() => {
  const shown = video.value?.episodes[episode.value]
  return video.value && shown?.sourceUrl ? playerForEpisode(video.value.player, shown) : null
})

const music = computed(() => content.value.kind === 'MUSIC' ? mapContentArticleToMusicDetail(props.article) : null)
const musicPlayer = useAudioPlayer(
  () => music.value?.audioSources ?? [],
  () => props.article.content.kind === 'MUSIC' ? createNativeAudioAdapter() : null
)
const musicLyrics = computed(() => music.value?.lyricsByTrackId[musicPlayer.activeId.value] ?? null)

const showsBody = computed(() => props.article.type !== 'LITERATURE')
const galleryImages = computed(() => mapGalleryImages(props.article))
const baselineChapters = computed(() => props.baseline?.content.kind === 'LITERATURE' ? props.baseline.content.chapters : null)

const stage = ref<HTMLElement | null>(null)

watch(episode, () => {
  const reduced = prefersReducedMotion()
  stage.value?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
})
</script>

<template>
  <div class="review-article" data-testid="review-article-preview">
    <!-- 顶部独立特色媒介舞台（视频播放器 / 音乐播放器 / 图集画廊 / 游戏版本资源核验台 / 多章小说审阅台） -->
    <section ref="stage" class="review-article__stage" data-testid="review-article-stage">
      <template v-if="content.kind === 'VIDEO'">
        <div
          v-if="videoPlayer || videoEpisode"
          :class="['review-video-stage', { 'review-video-stage--multi': videoEpisodes.length > 1 }]"
        >
          <div
            v-bind="videoEpisodes.length > 1
              ? { 'id': activeEpisodeIds.panelId, 'role': 'tabpanel', 'aria-labelledby': activeEpisodeIds.tabId }
              : undefined"
          >
            <VideoPlayerPanel v-if="videoPlayer" preview :player="videoPlayer" :max-height="PLAYER_MAX_HEIGHT" />
            <div v-else-if="videoEpisode" class="review-article__screen">
              <div class="review-unavailable review-unavailable--dark">
                <UIcon name="i-lucide-file-x" />
                <span>{{ t(`${PREVIEW}.unavailableFile`, { id: videoEpisode.source.id }) }}</span>
              </div>
            </div>
          </div>
          <ReviewVideoEpisodes
            v-if="videoEpisodes.length > 1"
            v-model="episode"
            :episodes="videoEpisodes"
            :id-prefix="episodeTabsPrefix"
          />
        </div>
      </template>

      <template v-else-if="content.kind === 'MUSIC'">
        <MusicPlayer
          v-if="music?.audioSources.length"
          :title="article.title"
          :artist="music.artist"
          :album="music.album"
          :release-date="music.releaseDate"
          :cover-url="music.coverUrl"
          :tracks="music.audioSources"
          :lyrics-source="musicLyrics"
          :player="musicPlayer"
        />
      </template>

      <div v-else-if="content.kind === 'GALLERY' && galleryImages.length" class="review-article__stage-card review-article__stage-card--gallery">
        <GalleryImageCollection :images="galleryImages" :layout-style="content.layoutStyle || 'MASONRY'" :title="article.title" />
      </div>

      <ReviewGamePreview
        v-else-if="content.kind === 'GAME'"
        :article="article"
        :content="content"
      />

      <ReviewLiteraturePreview
        v-else-if="content.kind === 'LITERATURE'"
        :article-id="article.id"
        :chapters="content.chapters"
        :baseline="baselineChapters"
        :intro-html="article.bodyHtml"
        @flag-chapters="emit('flagChapters', $event)"
      />
    </section>

    <!-- 底部独立文稿卡片（无冗余表单小标题，保持纯粹阅读流） -->
    <section v-if="showsBody" class="review-article__card" data-testid="review-article-card">
      <div class="review-article__body">
        <RichTextContent
          v-if="article.bodyHtml?.trim()"
          :html="article.bodyHtml"
          variant="reading"
          reveal-hidden-rules
          data-testid="review-article-body"
        >
          <template #empty>
            {{ t(`${PREVIEW}.bodyEmpty`) }}
          </template>
        </RichTextContent>
        <ReviewEmptyState
          v-else
          data-testid="review-article-body"
          icon="i-lucide-file-text"
          :message="t(`${PREVIEW}.bodyEmpty`)"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.review-article {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}

.review-article__stage {
  width: 100%;
  min-width: 0;
}

.review-article__stage:empty {
  display: none;
}

.review-article__stage-card,
.review-article__card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  padding: 26px 30px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  overflow-wrap: break-word;
  background: var(--md-sys-color-surface-container-low);
}

.review-article__stage-card--gallery {
  padding: 16px;
}

.review-article__stage-card--gallery :deep([data-testid="gallery-image-collection"]) {
  padding: 0;
  background: transparent;
}

.review-video-stage--multi {
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.review-video-stage--multi :deep([data-testid="video-player-panel"]),
.review-video-stage--multi .review-article__screen {
  border-radius: 0;
}

.review-article__screen {
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: #000;
}

.review-article__body h2 {
  margin: 0 0 12px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 13px;
  font-weight: 700;
}

.review-article :deep(.review-chip) {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 1px 8px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-high);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.review-article :deep(.review-chip--strong) {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.review-article :deep(.review-chip--error) {
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.review-article :deep(.review-unavailable) {
  display: flex;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: var(--md-sys-shape-medium, 12px);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 13px;
  text-align: center;
}

.review-article :deep(.review-unavailable svg) {
  width: 28px;
  height: 28px;
}

.review-article :deep(.review-unavailable--dark) {
  aspect-ratio: 16/9;
  max-height: max(360px, calc(100vh - 260px));
  color: #cbd5e1;
}

@media (max-width: 760px) {
  .review-article__stage-card,
  .review-article__card {
    padding: 18px 16px;
  }
}
</style>
