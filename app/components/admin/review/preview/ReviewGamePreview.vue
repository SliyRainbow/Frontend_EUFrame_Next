<script setup lang="ts">
/**
 * 审核台左栏游戏前台展映舞台：
 * 严格遵循「左栏 = 前台读者所见视图，右栏素材 = 交付构建包与网盘外链核验」单一职责边界。
 * 仅当作品包含实机截图或宣传视频（`content.media` 非空）时呈现全出血 16:9 多模态轮播舞台（`GameDetailHero`）；
 * 无额外展映媒体时不渲染占位框，使左栏直接呈现纯粹的游戏介绍正文卡片。
 */
import { computed } from 'vue'
import GameDetailHero from '../../../content/detail/GameDetailHero.vue'
import type {
  ArticleTypedContent,
  ContentArticleDetail
} from '../../../../features/content/model/article'
import type { GameShowcaseItemView } from '../../../../features/content/model/gameDetail'
import { buildGameShowcaseMedia } from '../../../../features/content/presentation/gameDetail'
import { safeImageUrl, safeMediaUrl } from '../../../../utils/safeUrl'

const props = withDefaults(defineProps<{
  article?: ContentArticleDetail | null
  content: Extract<ArticleTypedContent, { kind: 'GAME' }>
}>(), {
  article: null
})

const showcaseItems = computed<GameShowcaseItemView[]>(() => {
  const rawMedia = props.content.media ?? []
  if (!rawMedia.length) return []
  if (props.article) {
    return buildGameShowcaseMedia(props.article)
  }
  return [...rawMedia]
    .sort((a, b) => a.position - b.position)
    .flatMap((entry): GameShowcaseItemView[] => {
      const mime = (entry.source.mimeType ?? '').toLowerCase()
      const isVideo = mime.startsWith('video/')
      const isImage = mime.startsWith('image/')
      if (!isVideo && !isImage) return []
      const url = isVideo ? safeMediaUrl(entry.source.url) : safeImageUrl(entry.source.url)
      if (!url) return []
      return [{
        id: `${isVideo ? 'video' : 'image'}-${entry.source.id || entry.position}`,
        assetId: entry.source.id,
        kind: isVideo ? 'video' : 'image',
        url,
        mimeType: entry.source.mimeType,
        label: entry.label.trim(),
        width: entry.source.width,
        height: entry.source.height,
        durationMs: entry.source.durationMs
      }]
    })
})
</script>

<template>
  <div v-if="showcaseItems.length" data-testid="review-game-preview" class="review-game">
    <div class="review-game__hero" data-testid="review-game-showcase">
      <GameDetailHero
        :url="article?.cover?.url ?? ''"
        :media="showcaseItems"
        :title="article?.title ?? ''"
      />
    </div>
  </div>
</template>

<style scoped>
.review-game {
  width: 100%;
  min-width: 0;
}

.review-game__hero {
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 24px);
}

.review-game__hero :deep(.game-detail-hero) {
  margin: 0;
  border-radius: var(--md-sys-shape-extra-large, 24px);
}
</style>
