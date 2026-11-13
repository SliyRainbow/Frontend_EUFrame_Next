<script setup lang="ts">
/**
 * 审核台左栏：读者将来看到的作品本身。标题、简介、标签、封面与分集在右栏。
 *
 * 最上面是作品的门面，撑满左栏：视频、音乐直接放前台的播放器（字幕、滚动歌词与读者看到的一样，
 * 音乐的曲目在播放器自带的播放队列里），其它类型是完整的封面（不裁切，审核要看到整张图）。
 * 门面直接放在底色上；往下的白底卡片只放内容：图集、游戏文件、小说章节这类主体，再是正文。
 * 取不到的文件在原位置标出来，不让整块预览失败。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ArticleRichText from '../../content/detail/ArticleRichText.vue'
import GalleryImageCollection from '../../content/detail/GalleryImageCollection.vue'
import MusicPlayer from '../../content/music/MusicPlayer.vue'
import VideoPlayerPanel from '../../content/detail/VideoPlayerPanel.vue'
import ReviewGamePreview from './preview/ReviewGamePreview.vue'
import ReviewLiteraturePreview from './preview/ReviewLiteraturePreview.vue'
import { createNativeAudioAdapter, useAudioPlayer } from '../../../composables/content/useAudioPlayer'
import type { ContentArticleDetail } from '../../../features/content/model/content-article'
import { mapGalleryImages } from '../../../features/content/presentation/content-gallery-detail'
import { mapContentArticleToMusicDetail } from '../../../features/content/presentation/content-music-detail'
import { mapContentArticleToVideoDetail, playerForEpisode } from '../../../features/content/presentation/content-video-detail'

const props = withDefaults(defineProps<{
  article: ContentArticleDetail
  /** 线上版本：预览修订稿时传入，小说目录据此标出改动 */
  baseline?: ContentArticleDetail | null
}>(), { baseline: null })
/** 视频放哪一集：右栏的分集列表来选 */
const episode = defineModel<number>('episode', { default: 0 })

const PREVIEW = 'admin.content.review.preview'
/** 播放器撑满左栏时不超出屏幕：减去站点顶栏、审核台工具栏与底部结论条 */
const PLAYER_MAX_HEIGHT = 'max(360px, calc(100vh - 300px))'
const { t } = useI18n()

const content = computed(() => props.article.content)

const video = computed(() => content.value.kind === 'VIDEO' ? mapContentArticleToVideoDetail(props.article) : null)
const videoEpisode = computed(() => content.value.kind === 'VIDEO' ? content.value.episodes[episode.value] ?? null : null)
const videoPlayer = computed(() => {
  const shown = video.value?.episodes[episode.value]
  return video.value && shown?.sourceUrl ? playerForEpisode(video.value.player, shown) : null
})

// 音乐：审核台自己的播放器，不进站点的全局播放队列（那是审核员自己听歌用的）
const music = computed(() => content.value.kind === 'MUSIC' ? mapContentArticleToMusicDetail(props.article) : null)
const musicPlayer = useAudioPlayer(
  () => music.value?.audioSources ?? [],
  () => props.article.content.kind === 'MUSIC' ? createNativeAudioAdapter() : null
)
/** 没有歌词的曲目就不显示歌词，不拿别的曲目的顶上 */
const musicLyrics = computed(() => music.value?.lyricsByTrackId[musicPlayer.activeId.value] ?? null)

/** 图集、游戏、小说在门面之外还有主体内容；视频、音乐的主体就是播放器 */
const hasMainContent = computed(() => content.value.kind === 'GALLERY' || content.value.kind === 'GAME' || content.value.kind === 'LITERATURE')
/** 小说的正文在章节里，作品正文只是介绍：没写就不占位 */
const showsBody = computed(() => props.article.type !== 'LITERATURE' || Boolean(props.article.bodyHtml.trim()))
const galleryImages = computed(() => mapGalleryImages(props.article))
const baselineChapters = computed(() => props.baseline?.content.kind === 'LITERATURE' ? props.baseline.content.chapters : null)
const coverNote = computed(() => {
  const cover = props.article.cover
  return cover ? t(`${PREVIEW}.unavailableFile`, { id: cover.id }) : t(`${PREVIEW}.coverEmpty`)
})

const stage = ref<HTMLElement | null>(null)

/**
 * 在右栏换了一集：播放器滚出视野了就带回来，不然往下看正文时点了分集看不到画面。
 * nearest：已经整个看得见时不动；预览在审核台自己的滚动容器里，由浏览器按容器算。
 */
watch(episode, () => {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  stage.value?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
})
</script>

<template>
  <div class="review-article" data-testid="review-article-preview">
    <section ref="stage" class="review-article__stage">
      <template v-if="content.kind === 'VIDEO'">
        <VideoPlayerPanel v-if="videoPlayer" preview :player="videoPlayer" :max-height="PLAYER_MAX_HEIGHT" />
        <div v-else class="review-article__screen">
          <div class="review-unavailable review-unavailable--dark">
            <UIcon :name="videoEpisode ? 'i-lucide-file-x' : 'i-lucide-film'" />
            <span>{{ videoEpisode ? t(`${PREVIEW}.unavailableFile`, { id: videoEpisode.source.id }) : t(`${PREVIEW}.video.empty`) }}</span>
          </div>
        </div>
      </template>
      <template v-else-if="content.kind === 'MUSIC'">
        <MusicPlayer
          v-if="music?.audioSources.length"
          :title="article.title" :artist="music.artist" :album="music.album"
          :cover-url="music.coverUrl" :tracks="music.audioSources" :lyrics-source="musicLyrics" :player="musicPlayer"
        />
        <div v-else class="review-unavailable review-article__placeholder">
          <UIcon name="i-lucide-music" /><span>{{ t(`${PREVIEW}.music.empty`) }}</span>
        </div>
      </template>
      <div v-else class="review-article__cover" data-testid="review-cover">
        <img v-if="article.cover?.url" loading="lazy" decoding="async" :src="article.cover.url" :alt="t(`${PREVIEW}.coverAlt`)">
        <div v-else class="review-unavailable">
          <UIcon name="i-lucide-image-off" /><span>{{ coverNote }}</span>
        </div>
      </div>
    </section>

    <div v-if="hasMainContent || showsBody" class="review-article__card" data-testid="review-article-card">
      <section v-if="hasMainContent" class="review-article__content">
        <GalleryImageCollection v-if="content.kind === 'GALLERY'" :images="galleryImages" :layout-style="content.layoutStyle" :title="article.title" />
        <ReviewGamePreview v-else-if="content.kind === 'GAME'" :content="content" />
        <ReviewLiteraturePreview v-else-if="content.kind === 'LITERATURE'" :article-id="article.id" :chapters="content.chapters" :baseline="baselineChapters" />
      </section>
      <section v-if="showsBody" class="review-article__body">
        <h2>{{ t(`${PREVIEW}.${article.type === 'LITERATURE' ? 'introduction' : 'body'}`) }}</h2>
        <ArticleRichText :html="article.bodyHtml" data-testid="review-article-body">
          <template #empty>{{ t(`${PREVIEW}.bodyEmpty`) }}</template>
        </ArticleRichText>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* 列宽只由左栏定：auto 列会被最长的一段不可断内容（长文件名、邮箱、链接）撑开，窄屏时整栏跟着溢出 */
.review-article { display:grid; grid-template-columns:minmax(0,1fr); gap:0; padding-bottom:48px; }
/* 门面直接放在底色上，撑满左栏 */
.review-article__stage { width:100%; padding:28px 32px 0; }
/* 白底只给内容：主体与正文放在一张卡片里，与门面同宽 */
/* 长网址、长文件名放不下时断开，不把卡片撑出左栏 */
.review-article__card { display:grid; grid-template-columns:minmax(0,1fr); gap:28px; margin:24px 32px 0; padding:28px 32px; border-radius:var(--md-sys-shape-extra-large,28px); overflow-wrap:break-word; background:var(--md-sys-color-surface-container-lowest); }
/* width 写死 100%：只靠 aspect-ratio 撑宽时，max-height 会反过来把宽度压窄、贴到左边 */
.review-article__cover { display:grid; width:100%; aspect-ratio:16/9; max-height:min(560px,60vh); place-items:center; overflow:hidden; border-radius:var(--md-sys-shape-extra-large,28px); background:var(--md-sys-color-surface-container-highest); }
.review-article__cover > img { width:100%; height:100%; object-fit:contain; }
.review-article__screen { overflow:hidden; border-radius:var(--md-sys-shape-extra-large,28px); background:#000; }
.review-article__placeholder { border-radius:var(--md-sys-shape-extra-large,28px); background:var(--md-sys-color-surface-container-highest); }
.review-article__body h2 { margin-bottom:12px; color:var(--md-sys-color-on-surface-variant); font-size:13px; font-weight:600; }
.review-article :deep(.review-chip) { display:inline-flex; align-items:center; border-radius:9999px; padding:1px 8px; color:var(--md-sys-color-on-surface-variant); background:var(--md-sys-color-surface-container-high); font-size:11px; font-weight:500; white-space:nowrap; }
.review-article :deep(.review-chip--strong) { color:var(--md-sys-color-on-secondary-container); background:var(--md-sys-color-secondary-container); }
.review-article :deep(.review-chip--error) { color:var(--md-sys-color-on-error-container); background:var(--md-sys-color-error-container); }
.review-article :deep(.review-unavailable) { display:flex; min-height:120px; align-items:center; justify-content:center; flex-direction:column; gap:8px; padding:16px; border-radius:var(--md-sys-shape-medium,12px); color:var(--md-sys-color-on-surface-variant); font-size:13px; text-align:center; }
.review-article :deep(.review-unavailable svg) { width:28px; height:28px; }
.review-article :deep(.review-unavailable--dark) { aspect-ratio:16/9; max-height:max(360px,calc(100vh - 300px)); color:#cbd5e1; }
@media (max-width:700px) {
  .review-article__stage { padding:22px 18px 0; }
  .review-article__card { margin:18px 18px 0; padding:22px 18px; }
}
</style>
