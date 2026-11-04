<script setup lang="ts">
/**
 * 首页「推荐」里的一张卡片：上方一行推荐理由，内容卡本身（MixedContentCard），右上角「⋯」里的不感兴趣，
 * 说了之后原位盖上提示与「撤销」。只用在按他本人兴趣排的推荐里（见 HomeFeedPanel）：
 * 热度排序里说不感兴趣什么也不会变，不该给这个入口。
 *
 * 推荐理由放在卡片上方（同社交信息流里「某某赞过」那一行的位置）：五种内容卡片的版式各不相同，
 * 写在外面一处就够，也不挡封面。佐证的名字（标签、他看过的那部）看不到了就换一句不带名字的。
 * 点开卡片（包括中键在新标签页打开）报一次点击，算各路召回的点击率。
 *
 * 菜单：「不感兴趣」（这部作品，立即可点）、「不想看：作者」（不是他本人时）、「不想看：标签」（与他兴趣对上的，最多三个）。
 * 后两项在指针移到 ⋯ 上或聚焦时才去取，取到之前菜单里是一行「加载中」。
 * 触屏没有悬停，⋯ 常显；有悬停的设备上悬停或聚焦卡片时才出现，不给每张卡添噪音。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UMdMenuItem } from '../UMdMenu.vue'
import MixedContentCard from '../content/cards/MixedContentCard.vue'
import type {
  NotInterestedTarget,
  RecommendationReasonChannel,
  RecommendedFeedItem
} from '../../features/recommendation/model/recommendation'
import type { RecommendationCardFeedback } from '../../composables/recommendation/useRecommendationCardFeedback'

const props = defineProps<{
  item: RecommendedFeedItem
  feedback: RecommendationCardFeedback
}>()

const { t } = useI18n()

const ICONS: Record<NotInterestedTarget['kind'], string> = {
  article: 'i-lucide-thumbs-down',
  author: 'i-lucide-user-x',
  tag: 'i-lucide-tag'
}

const REASON_ICONS: Record<RecommendationReasonChannel, string> = {
  FOLLOWING: 'i-lucide-user-check',
  INTEREST: 'i-lucide-tag',
  SIMILAR: 'i-lucide-users',
  TITLE: 'i-lucide-library',
  TRENDING: 'i-lucide-flame',
  FRESH: 'i-lucide-sparkle'
}
/** 这三路的说法里有佐证的名字；名字没有了就用 …Generic 那句 */
const NAMED_REASONS = new Set<RecommendationReasonChannel>(['INTEREST', 'SIMILAR', 'TITLE'])

const articleId = computed(() => String(props.item.id))
const reason = computed(() => props.item.recommendationReason)
const reasonText = computed(() => {
  const current = reason.value
  if (!current) return ''
  const key = `recommendation.reason.${current.channel.toLowerCase()}`
  if (!NAMED_REASONS.has(current.channel)) return t(key)
  return current.subject ? t(key, { subject: current.subject }) : t(`${key}Generic`)
})
const dismissed = computed(() => props.feedback.targetOf(articleId.value))
const busy = computed(() => props.feedback.isBusy(articleId.value))
const options = computed(() => props.feedback.optionsOf(articleId.value))

const targets = computed<NotInterestedTarget[]>(() => {
  const list: NotInterestedTarget[] = [{ kind: 'article', id: articleId.value }]
  const loaded = options.value
  if (loaded?.author) list.push({ kind: 'author', id: loaded.author.id, name: loaded.author.name })
  loaded?.tags.forEach(tag => list.push({ kind: 'tag', id: tag.id, name: tag.name }))
  return list
})

function keyOf(target: NotInterestedTarget): string {
  return `${target.kind}:${target.id}`
}

const menuItems = computed<UMdMenuItem[]>(() => {
  const items: UMdMenuItem[] = targets.value.map(target => ({
    key: keyOf(target),
    icon: ICONS[target.kind],
    label: target.kind === 'article'
      ? t('recommendation.notInterested.article')
      : t(`recommendation.notInterested.${target.kind}`, { name: target.name })
  }))
  if (!options.value) items.push({ key: 'loading', label: t('recommendation.notInterested.loading'), disabled: true })
  return items
})

const dismissedMessage = computed(() => {
  const target = dismissed.value
  if (!target) return ''
  return target.kind === 'article'
    ? t('recommendation.notInterested.dismissed.article')
    : t(`recommendation.notInterested.dismissed.${target.kind}`, { name: target.name })
})

function prefetch() {
  props.feedback.prefetchOptions(articleId.value)
}

function select(item: UMdMenuItem) {
  const target = targets.value.find(candidate => keyOf(candidate) === item.key)
  if (target) void props.feedback.markNotInterested(articleId.value, target)
}

/** 卡片整张是一个链接：点在链接上就是打开了这部作品 */
function recordOpen(event: MouseEvent) {
  if ((event.target as Element | null)?.closest('a')) props.feedback.recordOpen(articleId.value, reason.value)
}

function recordMiddleClick(event: MouseEvent) {
  if (event.button === 1) recordOpen(event)
}
</script>

<template>
  <div class="group/recommended" data-testid="recommended-content-card" :data-article-id="articleId">
    <p
      v-if="reason"
      data-testid="recommendation-reason"
      :data-reason="reason.channel"
      :title="reasonText"
      class="mb-1.5 flex min-w-0 items-center gap-1 px-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      <UIcon :name="REASON_ICONS[reason.channel]" class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="truncate">{{ reasonText }}</span>
    </p>

    <div class="relative">
      <MixedContentCard
        :item="item"
        :aria-hidden="dismissed ? 'true' : undefined"
        :inert="dismissed ? true : undefined"
        @click="recordOpen"
        @auxclick="recordMiddleClick"
      />

      <div
        v-if="!dismissed"
        class="absolute right-2 top-2 z-10 opacity-0 transition-opacity focus-within:opacity-100 group-hover/recommended:opacity-100 [@media(hover:none)]:opacity-100"
        @pointerenter="prefetch"
        @focusin="prefetch"
      >
        <UMdMenu
          :items="menuItems"
          :disabled="busy"
          :aria-label="t('recommendation.notInterested.menu')"
          :test-id="`recommended-card-menu-${articleId}`"
          trigger-class="size-8 rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65"
          @select="select"
        >
          <template #trigger>
            <UIcon name="i-lucide-more-horizontal" class="size-4" aria-hidden="true" />
          </template>
        </UMdMenu>
      </div>

      <!-- 盖住卡片但不改变高度：瀑布流不重排。MixedContentCard 的下外边距会穿出这一层，盖板刚好只盖卡片 -->
      <div
        v-else
        role="status"
        :data-testid="`recommended-card-dismissed-${articleId}`"
        class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 text-center"
      >
        <UIcon name="i-lucide-eye-off" class="size-5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
        <p class="text-sm text-[var(--md-sys-color-on-surface)]">{{ dismissedMessage }}</p>
        <div class="flex items-center gap-3 text-sm">
          <button
            type="button"
            :data-testid="`recommended-card-undo-${articleId}`"
            class="font-semibold text-[var(--md-sys-color-primary)] hover:underline disabled:opacity-40"
            :disabled="busy"
            @click="feedback.undo(articleId)"
          >
            {{ t('recommendation.notInterested.undo') }}
          </button>
          <NuxtLink
            to="/account/recommendation/not-interested"
            class="text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)]"
          >
            {{ t('recommendation.notInterested.manage') }}
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>
