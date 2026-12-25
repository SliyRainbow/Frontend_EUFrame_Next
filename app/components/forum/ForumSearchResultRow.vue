<script setup lang="ts">
/** 帖子搜索结果行：使用内容卡片的主题底板，展示标题、摘要和元信息。 */
import { useI18n } from '#imports'
import { formatMessageTime } from '../../utils/messageTime'
import type { SearchTopicItem } from '../../features/discovery/api/search'

defineProps<{ data: SearchTopicItem }>()
const { t } = useI18n()
</script>

<template>
  <NuxtLink
    :to="`/community/topic/${data.id}`"
    data-testid="forum-search-result-row"
    class="group block min-w-0 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:p-5"
  >
    <h3 class="line-clamp-2 break-words text-sm font-semibold leading-6 text-slate-900 transition-colors duration-150 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">{{ data.title }}</h3>
    <p v-if="data.excerpt" class="mt-2 line-clamp-2 break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
      {{ data.excerpt }}
    </p>
    <p class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 text-xs text-slate-500 dark:text-slate-400">
      <span class="max-w-full truncate rounded-md bg-[var(--ef-content-card-media)] px-2 py-1">{{ data.boardName }}</span>
      <span v-if="data.authorNickname" class="max-w-full truncate">{{ data.authorNickname }}</span>
      <span class="whitespace-nowrap">{{ t('forum.stats.replies', { count: data.replyCount }) }}</span>
      <span class="whitespace-nowrap">{{ t('forum.stats.views', { count: data.viewCount }) }}</span>
      <span class="whitespace-nowrap">{{ formatMessageTime(data.lastReplyAt) }}</span>
    </p>
  </NuxtLink>
</template>
