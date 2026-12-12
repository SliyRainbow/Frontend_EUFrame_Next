import type { InjectionKey, Ref } from 'vue'
import type { RecommendationCardFeedback } from './useRecommendationCardFeedback'

/** 每个 Nuxt 应用只创建一份反馈状态，卡片通过注入复用。 */
export interface ContentCardFeedbackContext {
  feedback: RecommendationCardFeedback
  enabled: Readonly<Ref<boolean>>
}
export const CONTENT_CARD_FEEDBACK: InjectionKey<ContentCardFeedbackContext> = Symbol('content-card-feedback')
