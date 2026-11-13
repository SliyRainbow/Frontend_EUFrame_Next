<script setup lang="ts">
/** 帖子流里的一行：作者头像 + 标题（状态/类型徽章）+ 摘要 + 话题标签 + 统计，右侧可选封面缩略图。 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { formatMessageTime } from '../../utils/message-time'
import type { ForumTopicSummary } from '../../features/forum/api/forum'

const props = defineProps<{ topic: ForumTopicSummary }>()
const { t } = useI18n()

const badges = computed(() => {
  const list: Array<{ key: string, label: string, cls: string }> = []
  if (props.topic.pinnedScope !== 'NONE') {
    list.push({ key: 'pinned', label: t('forum.badge.pinned'), cls: 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300' })
  }
  if (props.topic.featured) {
    list.push({ key: 'featured', label: t('forum.badge.featured'), cls: 'bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-300' })
  }
  if (props.topic.type === 'QUESTION') {
    list.push(props.topic.solved
      ? { key: 'solved', label: t('forum.badge.solved'), cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300' }
      : { key: 'question', label: t('forum.badge.question'), cls: 'bg-violet-100 text-violet-600 dark:bg-violet-900/50 dark:text-violet-300' })
  }
  if (props.topic.locked) {
    list.push({ key: 'locked', label: t('forum.badge.locked'), cls: 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400' })
  }
  return list
})
</script>

<template>
  <NuxtLink
    :to="`/community/topic/${topic.id}`"
    data-testid="forum-topic-item"
    class="flex gap-3 rounded-xl px-3 py-3.5 transition-colors duration-150 hover:bg-slate-50 dark:hover:bg-slate-800/60"
  >
    <img
      v-if="topic.author.avatarUrl"
      decoding="async"
      :src="topic.author.avatarUrl"
      :alt="topic.author.displayName"
      class="size-10 shrink-0 rounded-full object-cover"
      loading="lazy"
    >
    <div v-else class="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300">
      <UIcon name="i-lucide-user" class="size-5" />
    </div>

    <div class="min-w-0 flex-1">
      <p class="flex items-center gap-1.5">
        <span
          v-for="badge in badges"
          :key="badge.key"
          :class="['shrink-0 rounded px-1.5 py-0.5 text-[0.6875rem] font-medium', badge.cls]"
        >{{ badge.label }}</span>
        <span class="truncate font-medium text-slate-800 dark:text-slate-100">{{ topic.title }}</span>
      </p>
      <p v-if="topic.excerpt" class="mt-1 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">
        {{ topic.excerpt }}
      </p>
      <p v-if="topic.labels.length" class="mt-1.5 flex flex-wrap gap-1.5">
        <span
          v-for="label in topic.labels"
          :key="label.id"
          :class="[
            'rounded-full px-2 py-0.5 text-[0.6875rem]',
            label.kind === 'TOPIC'
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          ]"
        >{{ label.kind === 'TOPIC' ? '# ' : '' }}{{ label.name }}</span>
      </p>
      <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 dark:text-slate-500">
        <span class="text-slate-500 dark:text-slate-400">{{ topic.author.displayName }}</span>
        <span class="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{{ topic.boardName }}</span>
        <!-- 评分只在非 0 时出现：绝大多数新帖没有评分，常驻一个 0 只是噪音 -->
        <span
          v-if="topic.scoreTotal"
          data-testid="forum-topic-score"
          :class="['inline-flex items-center gap-0.5', topic.scoreTotal > 0 ? 'text-amber-500' : 'text-red-500']"
        >
          <UIcon name="i-lucide-award" class="size-3" />
          {{ topic.scoreTotal > 0 ? `+${topic.scoreTotal}` : topic.scoreTotal }}
        </span>
        <span>{{ formatMessageTime(topic.lastReplyAt) }}</span>
      </p>
    </div>

    <img
      v-if="topic.coverImage"
      decoding="async"
      :src="topic.coverImage"
      alt=""
      class="hidden h-[4.5rem] w-28 shrink-0 rounded-lg object-cover sm:block"
      loading="lazy"
    >

    <!-- 成熟论坛式的右侧统计列：回复数气泡 + 浏览量 -->
    <div class="hidden w-14 shrink-0 flex-col items-center justify-center gap-1 sm:flex">
      <span
        data-testid="topic-reply-bubble"
        :class="[
          'inline-flex min-w-9 items-center justify-center rounded-full px-2 py-1 text-xs font-semibold',
          topic.replyCount > 0
            ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
            : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
        ]"
      >{{ topic.replyCount }}</span>
      <span class="inline-flex items-center gap-0.5 text-[0.6875rem] text-slate-400">
        <UIcon name="i-lucide-eye" class="size-3" />
        {{ topic.viewCount }}
      </span>
    </div>
  </NuxtLink>
</template>
