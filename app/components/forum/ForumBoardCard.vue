<script setup lang="ts">
/** 版块信息卡：图标、简介、统计与关注按钮。用于社区首页（选中版块时）与帖子详情右栏。 */
import { useI18n } from '#imports'
import ForumBoardModerators from './ForumBoardModerators.vue'
import type { ForumBoard } from '../../features/forum/api/forum'

defineProps<{
  board: ForumBoard
  following: boolean
}>()

const emit = defineEmits<{ follow: [] }>()
const { t } = useI18n()
</script>

<template>
  <section
    data-testid="forum-board-card"
    class="rounded-2xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
  >
    <div class="flex items-start gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-blue-400">
        <UIcon :name="board.icon || 'i-lucide-message-square'" class="size-5" />
      </span>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-base font-semibold text-slate-800 dark:text-slate-100">{{ board.name }}</h2>
        <p class="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{{ board.description }}</p>
      </div>
    </div>

    <div class="mt-3 flex items-center justify-between gap-2">
      <p class="flex gap-3 text-xs text-slate-400">
        <span>{{ t('forum.stats.topics', { count: board.topicCount }) }}</span>
        <span>{{ t('forum.stats.replies', { count: board.replyCount }) }}</span>
        <span>{{ t('forum.stats.follows', { count: board.followCount }) }}</span>
      </p>
      <button
        type="button"
        data-testid="board-follow-button"
        :disabled="following"
        :class="[
          'h-8 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors disabled:opacity-60',
          board.followed
            ? 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
            : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-500'
        ]"
        @click="emit('follow')"
      >
        {{ board.followed ? t('forum.board.following') : t('forum.board.follow') }}
      </button>
    </div>

    <ForumBoardModerators :board-slug="board.slug" />
  </section>
</template>
