<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import { formatContentDate } from '../../features/content/presentation/detailPresentation'
import { useSafeImageState } from '../../composables/ui/useSafeImageState'
import { vImageFailure } from '../../utils/imageFailure'
import type { ForumTopicSummary } from '../../features/forum/api/forum'
import { formatForumScore, forumScoreIcon } from '../../features/forum/presentation/score'

const props = withDefaults(defineProps<{ topic: ForumTopicSummary, compact?: boolean, showBoard?: boolean }>(), { compact: false, showBoard: true })
const { t, n } = useI18n()
const { url: coverUrl, hasImage: hasCover, onError: onCoverError } = useSafeImageState(() => props.topic.coverImage)
const activityAt = computed(() => props.topic.lastReplyAt || props.topic.createdAt)
const activityLabel = computed(() => t(props.topic.replyCount > 0 ? 'forum.feed.lastReply' : 'forum.feed.published'))

const badges = computed(() => {
  const list: Array<{ key: string, label: string, icon: string }> = []
  if (props.topic.pinnedScope !== 'NONE' && !props.compact) {
    list.push({ key: 'pinned', label: t('forum.badge.pinned'), icon: 'i-lucide-pin' })
  }
  if (props.topic.featured) list.push({ key: 'featured', label: t('forum.badge.featured'), icon: 'i-lucide-sparkles' })
  if (props.topic.type === 'QUESTION') {
    list.push(props.topic.solved
      ? { key: 'solved', label: t('forum.badge.solved'), icon: 'i-lucide-circle-check' }
      : { key: 'question', label: t('forum.badge.question'), icon: 'i-lucide-circle-help' })
  }
  if (props.topic.locked) list.push({ key: 'locked', label: t('forum.badge.locked'), icon: 'i-lucide-lock-keyhole' })
  return list
})
</script>

<template>
  <NuxtLink
    :to="`/community/topic/${topic.id}`"
    data-testid="forum-topic-item"
    class="forum-topic"
    :class="{ 'forum-topic--compact': compact, 'forum-topic--without-board': !showBoard }"
  >
    <span v-if="compact" class="forum-topic__pin" aria-hidden="true">
      <UIcon name="i-lucide-pin" class="size-4" />
    </span>
    <ContentPublisherAvatar v-else :src="topic.author.avatarUrl" class="forum-topic__avatar" />

    <div class="forum-topic__body">
      <h3 class="forum-topic__title" :title="topic.title">{{ topic.title }}</h3>
      <div class="forum-topic__activity">
        <template v-if="!compact">
          <span class="forum-topic__author">{{ topic.author.displayName }}</span>
          <span class="forum-topic__time" :title="activityLabel">
            <UIcon :name="topic.replyCount > 0 ? 'i-lucide-corner-up-left' : 'i-lucide-clock'" class="size-3" aria-hidden="true" />
            <span class="sr-only">{{ activityLabel }}</span>
            <time :datetime="activityAt">{{ formatContentDate(activityAt) }}</time>
          </span>
        </template>
        <span v-for="badge in badges" :key="badge.key" class="forum-topic__badge" :class="`forum-topic__badge--${badge.key}`">
          <UIcon :name="badge.icon" class="size-3" aria-hidden="true" />
          {{ badge.label }}
        </span>
        <span
          v-if="!compact && topic.scoreTotal"
          data-testid="forum-topic-score"
          class="forum-topic__badge"
          :class="{ 'forum-topic__badge--score-positive': topic.scoreTotal > 0 }"
          :aria-label="t('forum.score.badge', { score: topic.scoreTotal })"
        >
          <UIcon :name="forumScoreIcon(topic.scoreTotal)" class="size-3.5" aria-hidden="true" />
          {{ formatForumScore(topic.scoreTotal) }}
        </span>
      </div>
    </div>

    <span v-if="!compact && coverUrl" class="forum-topic__cover" aria-hidden="true">
      <img
        v-if="hasCover"
        :key="coverUrl"
        v-image-failure="onCoverError"
        :src="coverUrl"
        alt=""
        loading="lazy"
        decoding="async"
      >
      <UIcon v-else name="i-lucide-image" class="size-5" />
    </span>

    <span v-if="showBoard" class="forum-topic__board" :title="topic.labels.map(label => label.name).join(' · ') || undefined">{{ topic.boardName }}</span>
    <span
      data-testid="topic-reply-bubble"
      class="forum-topic__replies"
      :aria-label="t('forum.stats.replies', { count: n(topic.replyCount) })"
      :title="t('forum.feed.views', { count: n(topic.viewCount) })"
    >
      <UIcon name="i-lucide-message-circle" class="size-4" aria-hidden="true" />
      {{ n(topic.replyCount) }}
    </span>
  </NuxtLink>
</template>

<style scoped>
.forum-topic {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr) auto 7rem 3.5rem;
  grid-template-areas: "avatar body cover board replies";
  align-items: center;
  gap: 1rem;
  border-radius: var(--md-sys-shape-medium);
  padding: 1rem 0.75rem;
  color: var(--md-sys-color-on-surface);
  transition: background-color 150ms;
}
.forum-topic:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.forum-topic__avatar { grid-area: avatar; width: 2.5rem; height: 2.5rem; align-self: start; }
.forum-topic__body { grid-area: body; min-width: 0; }
.forum-topic__title { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 1rem; font-weight: 500; line-height: 1.5; overflow-wrap: anywhere; }
.forum-topic__activity { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; margin-top: 0.25rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; line-height: 1.5; }
.forum-topic__activity:empty { display: none; }
.forum-topic__author { max-width: 12rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.forum-topic__time, .forum-topic__badge { display: inline-flex; align-items: center; gap: 0.25rem; white-space: nowrap; }
.forum-topic__badge--pinned, .forum-topic__badge--featured, .forum-topic__badge--solved, .forum-topic__badge--score-positive { color: var(--md-sys-color-primary); }
.forum-topic__badge--score-positive { font-weight: 600; }
.forum-topic__board { grid-area: board; justify-self: end; max-width: 100%; border-radius: var(--md-sys-shape-extra-small); background: var(--md-sys-color-surface-container-high); padding: 0.125rem 0.5rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; line-height: 1.5; overflow-wrap: anywhere; }
.forum-topic__cover { grid-area: cover; display: grid; width: 4rem; height: 3rem; place-items: center; overflow: hidden; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface-variant); }
.forum-topic__cover img { width: 100%; height: 100%; object-fit: cover; }
.forum-topic__replies { grid-area: replies; display: inline-flex; min-height: 1.5rem; align-items: center; justify-content: end; gap: 0.375rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.875rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.forum-topic__pin { grid-area: avatar; display: grid; place-items: center; color: var(--md-sys-color-primary); }
.forum-topic--compact { min-height: 2.75rem; padding-block: 0.625rem; }
.forum-topic--compact .forum-topic__body { display: flex; align-items: center; gap: 0.75rem; }
.forum-topic--compact .forum-topic__title { font-size: 0.875rem; }
.forum-topic--compact .forum-topic__activity { flex-shrink: 0; margin: 0; }
.forum-topic--compact.forum-topic--without-board { grid-template-columns: 2.5rem minmax(0, 1fr) 3.5rem; grid-template-areas: "avatar body replies"; }
@media (max-width: 639px) {
  .forum-topic {
    grid-template-columns: 2rem minmax(0, 1fr) auto;
    grid-template-areas: "avatar body body" ". board replies";
    align-items: start;
    gap: 0.5rem 0.75rem;
    padding: 0.875rem 0.5rem;
  }
  .forum-topic__avatar { width: 2rem; height: 2rem; }
  .forum-topic__cover { display: none; }
  .forum-topic__board { justify-self: start; }
  .forum-topic__replies { align-self: center; font-size: 0.75rem; }
  .forum-topic__activity { gap: 0.25rem 0.5rem; }
  .forum-topic--compact { grid-template-areas: "avatar body replies"; align-items: center; }
  .forum-topic--compact.forum-topic--without-board { grid-template-columns: 2rem minmax(0, 1fr) auto; }
  .forum-topic--compact .forum-topic__board, .forum-topic--compact .forum-topic__activity { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .forum-topic { transition: none; }
}
@media (hover: hover) {
  .forum-topic:hover { background: var(--md-sys-color-surface-container); }
}
</style>
