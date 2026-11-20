import { computed, type Ref } from 'vue'
import { useI18n } from '#imports'
import { richTextToPlainText } from '../../features/content/presentation/rich-text-sanitizer'
import type { VideoDetailDTO } from '../../features/content/model/video-detail'
import { useSeo } from '../ui/useSeo'

export function useVideoDetailPresentation(
  detail: Ref<VideoDetailDTO>,
  loaded: Readonly<Ref<boolean>>
) {
  const { t } = useI18n()

  useSeo({
    title: () => detail.value.title || t('seo.video.index.title'),
    description: () => {
      const plainText = detail.value.summary.trim() || richTextToPlainText(detail.value.description)
      if (!plainText) return t('seo.video.detail.descriptionFallback')
      return plainText.length > 155 ? `${plainText.slice(0, 155)}…` : plainText
    },
    image: () => detail.value.player.posterUrl || null,
    ogType: 'article'
  })

  const hasTitle = computed(() => detail.value.title.trim().length > 0)
  const hasAuthor = computed(() => detail.value.author.id.length > 0 || detail.value.author.nickname.trim().length > 0)
  const hasEpisodes = computed(() => detail.value.episodes.length > 0)
  const hasRecommendations = computed(() => detail.value.recommendations.length > 0)
  const hasPromotion = computed(() => detail.value.promotionImageUrl.trim().length > 0)
  const hasDescription = computed(() => detail.value.description.trim().length > 0 || detail.value.tags.length > 0 || (detail.value.taxonomy?.length ?? 0) > 0)
  // 取不到数据就一直停在骨架屏：页面不渲染独立错误块，异常只通过 toast 告知，
  // 这样五类详情页在失败时的结构完全一致（不会出现某些页面还露着播放器/评论区）。
  const showSkeleton = computed(() => !loaded.value && !hasTitle.value)

  return {
    hasTitle,
    hasAuthor,
    hasEpisodes,
    hasRecommendations,
    hasPromotion,
    hasDescription,
    showSkeleton,
  }
}
