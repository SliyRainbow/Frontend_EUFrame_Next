<script setup lang="ts">
/** 帖子所属版块的信息卡，展示简介、统计、关注操作及版主信息。 */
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
      <p class="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400 [&>span]:whitespace-nowrap">
        <span>{{ t('forum.stats.topics', { count: board.topicCount }) }}</span>
        <span>{{ t('forum.stats.replies', { count: board.replyCount }) }}</span>
        <span>{{ t('forum.stats.follows', { count: board.followCount }) }}</span>
      </p>
      <md-filled-button
        type="button"
        data-testid="board-follow-button"
        class="board-follow shrink-0"
        :class="{ 'board-follow--followed': board.followed }"
        :disabled="following"
        @click="emit('follow')"
      >
        {{ board.followed ? t('forum.board.following') : t('forum.board.follow') }}
      </md-filled-button>
    </div>

    <ForumBoardModerators :board-slug="board.slug" />
  </section>
</template>

<style scoped>
/* 32px 高、12px 字：跟看板卡原来的小号关注按钮一致，md-* 默认 40px/14px 会把卡片底行撑高 */
.board-follow {
  --md-filled-button-container-height: 2rem;
  --md-filled-button-label-text-size: 0.75rem;
}

/* 已关注：容器换成中性 tonal，没关注才用主色实心 */
.board-follow--followed {
  --md-filled-button-container-color: var(--md-sys-color-secondary-container);
  --md-filled-button-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-hover-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-focus-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-pressed-label-text-color: var(--md-sys-color-on-secondary-container);
}
</style>
