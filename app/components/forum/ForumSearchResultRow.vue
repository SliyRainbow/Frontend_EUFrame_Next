<script setup lang="ts">
/** 搜索结果里的帖子行：标题 + 摘要 + 版块/作者/统计元信息，点击进详情。 */
import { useI18n } from '#imports'
import { formatMessageTime } from '../../utils/message-time'
import type { SearchTopicItem } from '../../services/search/search'

defineProps<{ data: SearchTopicItem }>()
const { t } = useI18n()
</script>

<template>
  <NuxtLink
    :to="`/community/topic/${data.id}`"
    data-testid="forum-search-result-row"
    class="block rounded-xl px-3 py-3 transition-colors duration-150 hover:bg-slate-50 dark:hover:bg-slate-800/60"
  >
    <p class="truncate font-medium text-slate-800 dark:text-slate-100">{{ data.title }}</p>
    <p v-if="data.excerpt" class="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
      {{ data.excerpt }}
    </p>
    <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 dark:text-slate-500">
      <span class="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{{ data.boardName }}</span>
      <span v-if="data.authorNickname" class="text-slate-500 dark:text-slate-400">{{ data.authorNickname }}</span>
      <span>{{ t('forum.stats.replies', { count: data.replyCount }) }}</span>
      <span>{{ t('forum.stats.views', { count: data.viewCount }) }}</span>
      <span>{{ formatMessageTime(data.lastReplyAt) }}</span>
    </p>
  </NuxtLink>
</template>
