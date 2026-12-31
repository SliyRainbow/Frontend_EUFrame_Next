<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import { formatContentDate } from '../../features/content/presentation/detailPresentation'
import { safeImageUrl } from '../../utils/safeUrl'
import { vImageFailure } from '../../utils/imageFailure'
import type { ForumTopicSummary } from '../../features/forum/api/forum'
import { formatForumScore, forumScoreIcon } from '../../features/forum/presentation/score'
import ForumSubjectLink from './ForumSubjectLink.vue'

const props = withDefaults(defineProps<{ topic: ForumTopicSummary, showBoard?: boolean }>(), { showBoard: true })
const { t, n } = useI18n()
const coverUrl = computed(() => safeImageUrl(props.topic.coverImage))
const failedCover = ref('')
const showCover = computed(() => Boolean(coverUrl.value) && failedCover.value !== coverUrl.value)
const excerpt = computed(() => {
  const text = props.topic.excerpt.trim()
  return text.replace(/\s+/g, '') === props.topic.title.replace(/\s+/g, '') ? '' : text
})
const activityAt = computed(() => props.topic.lastReplyAt || props.topic.createdAt)
const activityLabel = computed(() => t(props.topic.replyCount > 0 ? 'forum.feed.lastReply' : 'forum.feed.published'))
</script>

<template>
  <article
    data-testid="forum-topic-item"
    data-presentation="card"
    class="forum-topic-card"
    :class="{ 'forum-topic-card--featured': topic.featured }"
  >
    <div class="forum-topic-card__header">
      <ContentPublisherAvatar :src="topic.author.avatarUrl" class="forum-topic-card__avatar" />
      <span class="forum-topic-card__author">{{ topic.author.displayName }}</span>
      <span class="forum-topic-card__activity" :title="activityLabel">
        <UIcon :name="topic.replyCount > 0 ? 'i-lucide-corner-up-left' : 'i-lucide-clock'" class="size-3" aria-hidden="true" />
        <span class="sr-only">{{ activityLabel }}</span>
        <time :datetime="activityAt">{{ formatContentDate(activityAt) }}</time>
      </span>
      <span v-if="topic.featured" class="forum-topic-card__badge">
        <UIcon name="i-lucide-sparkles" class="size-3" aria-hidden="true" />{{ t('forum.badge.featured') }}
      </span>
    </div>

    <div class="forum-topic-card__content" :class="{ 'forum-topic-card__content--illustrated': showCover }">
      <div class="min-w-0">
        <h3 class="forum-topic-card__title">
          <NuxtLink :to="`/community/topic/${topic.id}`" class="forum-topic-card__link">{{ topic.title }}</NuxtLink>
        </h3>
        <p v-if="excerpt" data-testid="forum-topic-excerpt" class="forum-topic-card__excerpt">
          {{ excerpt }}
        </p>
      </div>
      <img
        v-if="showCover"
        :key="coverUrl"
        v-image-failure="source => { failedCover = source }"
        data-testid="forum-topic-preview"
        :src="coverUrl"
        alt=""
        loading="lazy"
        decoding="async"
        class="forum-topic-card__cover"
      >
    </div>

    <div class="forum-topic-card__footer">
      <div class="forum-topic-card__labels">
        <span v-if="showBoard" data-testid="forum-topic-board" class="forum-topic-card__board">{{ topic.boardName }}</span>
        <span v-if="topic.pinnedScope !== 'NONE'" class="forum-topic-card__state forum-topic-card__state--pinned">
          <UIcon name="i-lucide-pin" class="size-3" aria-hidden="true" />{{ t('forum.badge.pinned') }}
        </span>
        <span v-if="topic.type === 'QUESTION'" class="forum-topic-card__state" :class="topic.solved ? 'forum-topic-card__state--solved' : 'forum-topic-card__state--question'">
          <UIcon :name="topic.solved ? 'i-lucide-circle-check' : 'i-lucide-circle-help'" class="size-3" aria-hidden="true" />
          {{ t(topic.solved ? 'forum.badge.solved' : 'forum.badge.question') }}
        </span>
        <span v-if="topic.locked" class="forum-topic-card__state forum-topic-card__state--locked">
          <UIcon name="i-lucide-lock-keyhole" class="size-3" aria-hidden="true" />{{ t('forum.badge.locked') }}
        </span>
        <template v-for="label in topic.labels.slice(0, 2)" :key="label.id">
          <ForumSubjectLink v-if="label.kind === 'TOPIC'" :id="label.id" :name="label.name" />
          <span v-else class="forum-topic-card__tag"># {{ label.name }}</span>
        </template>
      </div>
      <div class="forum-topic-card__metrics">
        <span
          v-if="topic.scoreTotal"
          data-testid="forum-topic-score"
          class="forum-topic-card__score"
          :class="topic.scoreTotal > 0 ? 'forum-topic-card__score--positive' : 'forum-topic-card__score--negative'"
          :aria-label="t('forum.score.badge', { score: topic.scoreTotal })"
        >
          <UIcon :name="forumScoreIcon(topic.scoreTotal)" class="size-3.5" aria-hidden="true" />
          {{ formatForumScore(topic.scoreTotal) }}
        </span>
        <span :aria-label="t('forum.feed.views', { count: n(topic.viewCount) })">
          <UIcon name="i-lucide-eye" class="size-3.5" aria-hidden="true" />{{ n(topic.viewCount) }}
        </span>
        <span
          data-testid="topic-reply-bubble"
          :class="{ 'text-[var(--md-sys-color-primary)] font-medium': topic.replyCount > 0 }"
          :aria-label="t('forum.stats.replies', { count: n(topic.replyCount) })"
        >
          <UIcon name="i-lucide-message-circle" class="size-3.5" aria-hidden="true" />{{ n(topic.replyCount) }}
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.forum-topic-card {
  position: relative;
  display: grid;
  gap: 0.875rem;
  min-width: 0;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  padding: 1.125rem 1.25rem;
  color: var(--md-sys-color-on-surface);
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.forum-topic-card__link { transition: color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-topic-card__link::after { content: ''; position: absolute; inset: 0; border-radius: var(--md-sys-shape-large); }
.forum-topic-card__link:focus-visible { outline: none; }
.forum-topic-card__link:focus-visible::after { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-topic-card__header { display: flex; min-width: 0; align-items: center; flex-wrap: wrap; gap: 0.5rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; }
.forum-topic-card__avatar { width: 1.75rem; height: 1.75rem; }
.forum-topic-card__author { max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: var(--md-sys-color-on-surface); }
.forum-topic-card__activity, .forum-topic-card__badge, .forum-topic-card__state { display: inline-flex; align-items: center; gap: 0.25rem; white-space: nowrap; }
.forum-topic-card__badge { margin-left: auto; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); padding: 0.125rem 0.5rem; color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-topic-card__content { display: grid; min-width: 0; align-items: start; gap: 1rem; }
.forum-topic-card__content--illustrated { grid-template-columns: minmax(0, 1fr) 9rem; }
.forum-topic-card__title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 1rem; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.forum-topic-card__excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-top: 0.5rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.875rem; line-height: 1.6; overflow-wrap: anywhere; }
.forum-topic-card__cover { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--md-sys-shape-medium); }
.forum-topic-card__footer { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; line-height: 1.5; }
.forum-topic-card__labels { display: flex; min-width: 0; flex: 1 1 auto; flex-wrap: wrap; align-items: center; gap: 0.375rem 0.625rem; }
.forum-topic-card__board { border-radius: var(--md-sys-shape-full); padding: 0.125rem 0.625rem; background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface-variant); font-weight: 500; }
.forum-topic-card__state { color: var(--md-sys-color-primary); font-weight: 500; }
.forum-topic-card__state--locked { color: var(--md-sys-color-on-surface-variant); }
.forum-topic-card__tag { max-width: 10rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.forum-topic-card__metrics { display: flex; margin-left: auto; flex-shrink: 0; align-items: center; gap: 0.875rem; font-variant-numeric: tabular-nums; }
.forum-topic-card__metrics > span { display: inline-flex; align-items: center; gap: 0.25rem; }
.forum-topic-card__score--positive { color: var(--md-sys-color-primary); font-weight: 600; }
.forum-topic-card__score--negative { color: var(--md-sys-color-on-surface-variant); font-weight: 500; }
@media (max-width: 639px) {
  .forum-topic-card { gap: 0.75rem; padding: 1rem; }
  .forum-topic-card__content { gap: 0.75rem; }
  .forum-topic-card__content--illustrated { grid-template-columns: minmax(0, 1fr) 5.5rem; }
  .forum-topic-card__author { max-width: 8rem; }
  .forum-topic-card__tag { max-width: 7rem; }
}
@media (hover: hover) {
  .forum-topic-card:hover { background: var(--md-sys-color-surface-container); }
  .forum-topic-card:hover .forum-topic-card__link { color: var(--md-sys-color-primary); }
}
@media (prefers-reduced-motion: reduce) {
  .forum-topic-card,
  .forum-topic-card__link { transition: none; }
}
</style>
