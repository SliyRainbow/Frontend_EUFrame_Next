<script setup lang="ts">
/** 内容卡片共用的推荐反馈菜单、撤销和点击记录。 */
import { computed, inject } from 'vue'
import { useI18n } from '#imports'
import type { UMdMenuItem } from '../ui/UMdMenu.vue'
import { CONTENT_CARD_FEEDBACK } from '../../composables/recommendation/cardFeedbackContext'
import { resolveArticleDetailRoute } from '../../features/content/presentation/articleDetailRoute'
import type {
  NotInterestedTarget,
  RecommendationReasonChannel,
  RecommendedFeedItem
} from '../../features/recommendation/model/recommendation'
import type { RecommendationCardFeedback } from '../../composables/recommendation/useRecommendationCardFeedback'

const props = defineProps<{
  item: RecommendedFeedItem
  feedback?: RecommendationCardFeedback
}>()

const { t } = useI18n()
const shared = inject(CONTENT_CARD_FEEDBACK, undefined)
const feedback = computed(() => props.feedback ?? shared?.feedback)
const enabled = computed(() => Boolean(props.feedback || shared?.enabled.value))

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
  FRESH: 'i-lucide-sparkle',
  DISCOVERY: 'i-lucide-compass'
}
/** 这些推荐理由包含关联作品或标签名称，名称缺失时使用通用文案。 */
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
const dismissed = computed(() => enabled.value ? feedback.value?.targetOf(articleId.value) : undefined)
const busy = computed(() => feedback.value?.isBusy(articleId.value))
const options = computed(() => feedback.value?.optionsOf(articleId.value))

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
  feedback.value?.prefetchOptions(articleId.value)
}

function select(item: UMdMenuItem) {
  const target = targets.value.find(candidate => keyOf(candidate) === item.key)
  if (target) void feedback.value?.markNotInterested(articleId.value, target)
}

/** 只记录作品链接，标签筛选不计入作品打开次数。 */
function recordOpen(event: MouseEvent) {
  if (!enabled.value || dismissed.value) return
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null
  const href = resolveArticleDetailRoute(props.item.type, articleId.value)
  if (href && link?.getAttribute('href') === href) feedback.value?.recordOpen(articleId.value, reason.value, props.item.recommendationTracking)
}

function recordMiddleClick(event: MouseEvent) {
  if (event.button === 1) recordOpen(event)
}
</script>

<template>
  <div class="group/recommended relative flex min-w-0 flex-col" data-testid="content-feedback-card" :data-article-id="articleId">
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

    <div class="relative min-h-0 flex-1">
      <div
        data-testid="content-feedback-body"
        class="h-full"
        :aria-hidden="dismissed ? 'true' : undefined"
        :inert="dismissed ? true : undefined"
        @click="recordOpen"
        @auxclick="recordMiddleClick"
      >
        <slot />
      </div>

      <div
        v-if="enabled && !dismissed"
        class="absolute right-2 top-2 z-30 opacity-0 transition-opacity focus-within:opacity-100 group-hover/recommended:opacity-100 [@media(hover:none)]:opacity-100"
        @pointerenter="prefetch"
        @pointerdown="prefetch"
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

      <!-- 保留卡片尺寸和撤销入口，避免反馈操作导致列表跳动。 -->
      <div
        v-else-if="dismissed"
        role="status"
        :data-testid="`recommended-card-dismissed-${articleId}`"
        class="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 text-center"
      >
        <UIcon name="i-lucide-eye-off" class="size-5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
        <p class="text-sm text-[var(--md-sys-color-on-surface)]">
          {{ dismissedMessage }}
        </p>
        <div class="flex items-center gap-3 text-sm">
          <button
            type="button"
            :data-testid="`recommended-card-undo-${articleId}`"
            class="font-semibold text-[var(--md-sys-color-primary)] hover:underline disabled:opacity-40"
            :disabled="busy"
            @click="feedback?.undo(articleId)"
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
