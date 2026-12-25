<script setup lang="ts">
/**
 * 动态里的社区帖子，按 B 站「图文动态」的样子排：标题、正文摘要、配图九宫格，最后是版块与话题标签。
 *
 * 受限帖子（帖子或所在版块不公开）后端不下发摘要与配图，这里只说清楚「怎么才能看到」，
 * 不去猜正文、也不留一块空白装作有内容。没有正文配图时退回作者设的封面图（如果有）。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import DynamicImageGrid from './DynamicImageGrid.vue'
import type { FollowingTopicItem } from '../../features/discovery/model/followingTimeline'

const props = defineProps<{ topic: FollowingTopicItem; href: string }>()
const { t } = useI18n()

const images = computed(() => props.topic.images.length
  ? props.topic.images
  : (props.topic.coverImage ? [props.topic.coverImage] : []))

const restrictedHint = computed(() => {
  if (!props.topic.previewWithheld) return ''
  if (props.topic.viewAccess === 'REPLY') return t('feed.following.restricted.REPLY')
  if (props.topic.viewAccess === 'VIP') return t('feed.following.restricted.VIP')
  return t('feed.following.restricted.other')
})

const badge = computed(() => {
  if (props.topic.type !== 'QUESTION') return null
  return props.topic.solved
    ? { label: t('forum.badge.solved'), cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300' }
    : { label: t('forum.badge.question'), cls: 'bg-violet-100 text-violet-600 dark:bg-violet-900/50 dark:text-violet-300' }
})
</script>

<template>
  <div data-testid="dynamic-topic-body" class="flex flex-col gap-2">
    <NuxtLink :to="href" class="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
      <h3 class="flex items-start gap-1.5 text-[0.9375rem] font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
        <span
          v-if="badge"
          data-testid="dynamic-topic-badge"
          :class="['mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[0.6875rem] font-medium', badge.cls]"
        >{{ badge.label }}</span>
        <span data-testid="dynamic-topic-title">{{ topic.title }}</span>
      </h3>
      <p
        v-if="topic.excerpt"
        data-testid="dynamic-topic-excerpt"
        class="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300"
      >{{ topic.excerpt }}</p>
      <p
        v-else-if="restrictedHint"
        data-testid="dynamic-topic-restricted"
        class="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-1 text-xs text-slate-500 dark:text-slate-400"
      >
        <UIcon name="i-lucide-lock-keyhole" class="size-3.5" />
        {{ restrictedHint }}
      </p>
    </NuxtLink>

    <DynamicImageGrid :images="images" :alt="topic.title" :to="href" />

    <p class="flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
      <NuxtLink
        :to="{ path: '/community', query: { board: topic.boardSlug } }"
        data-testid="dynamic-topic-board"
        class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-2 py-0.5 text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
      >
        <UIcon name="i-lucide-messages-square" class="size-3" />
        {{ topic.boardName }}
      </NuxtLink>
      <span
        v-for="label in topic.labels"
        :key="label.id"
        :class="[
          'rounded-full px-2 py-0.5',
          label.kind === 'TOPIC'
            ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
        ]"
      >{{ label.kind === 'TOPIC' ? '# ' : '' }}{{ label.name }}</span>
    </p>
  </div>
</template>
