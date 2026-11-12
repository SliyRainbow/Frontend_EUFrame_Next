<script setup lang="ts">
/** 投票面板：未投时展示可选项，已投/已截止/未登录时展示结果条。 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import { formatMessageTime } from '../../utils/message-time'
import type { ForumPoll } from '../../features/forum/api/forum'

const props = defineProps<{
  poll: ForumPoll
  canVote: boolean
  submitting: boolean
}>()

const emit = defineEmits<{ vote: [optionIds: string[]] }>()
const { t } = useI18n()

const selected = ref<string[]>([])
const hasVoted = computed(() => props.poll.votedOptionIds.length > 0)
const showResult = computed(() => hasVoted.value || props.poll.ended || !props.canVote)
const multiple = computed(() => props.poll.kind === 'MULTIPLE')
const totalVotes = computed(() =>
  props.poll.options.reduce((sum, option) => sum + option.voteCount, 0))

function toggleOption(id: string) {
  if (multiple.value) {
    selected.value = selected.value.includes(id)
      ? selected.value.filter(item => item !== id)
      : [...selected.value, id]
  } else {
    selected.value = [id]
  }
}

function percent(count: number): number {
  return totalVotes.value === 0 ? 0 : Math.round((count / totalVotes.value) * 100)
}
</script>

<template>
  <section
    data-testid="forum-poll-panel"
    class="mt-5 rounded-2xl border border-slate-100 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
  >
    <p class="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
      <UIcon name="i-lucide-bar-chart-3" class="size-4 text-blue-600" />
      {{ t('forum.topic.poll.title') }}
      <span class="text-xs font-normal text-slate-400">{{ t('forum.topic.poll.voters', { count: poll.voterCount }) }}</span>
      <span v-if="multiple" class="text-xs font-normal text-slate-400">{{ t('forum.topic.poll.multipleHint') }}</span>
      <span v-if="poll.ended" class="rounded bg-slate-200 px-1.5 py-0.5 text-[0.6875rem] text-slate-500 dark:bg-slate-700 dark:text-slate-400">
        {{ t('forum.topic.poll.ended') }}
      </span>
      <span v-else-if="poll.endAt" class="text-xs font-normal text-slate-400">
        {{ t('forum.topic.poll.endAt', { time: formatMessageTime(poll.endAt) }) }}
      </span>
    </p>

    <!-- 结果视图 -->
    <div v-if="showResult" class="mt-3 space-y-2.5">
      <div v-for="option in poll.options" :key="option.id" data-testid="poll-result-row">
        <div class="flex items-baseline justify-between gap-2 text-sm">
          <span class="flex min-w-0 items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <span class="truncate">{{ option.label }}</span>
            <UIcon
              v-if="poll.votedOptionIds.includes(option.id)"
              name="i-lucide-check-circle-2"
              class="size-3.5 shrink-0 text-blue-600"
            />
          </span>
          <span class="shrink-0 text-xs text-slate-400">{{ option.voteCount }} · {{ percent(option.voteCount) }}%</span>
        </div>
        <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            class="h-full rounded-full bg-blue-500 transition-[width] duration-300"
            :style="{ width: `${percent(option.voteCount)}%` }"
          />
        </div>
      </div>
    </div>

    <!-- 投票视图 -->
    <div v-else class="mt-3 space-y-2">
      <button
        v-for="option in poll.options"
        :key="option.id"
        type="button"
        data-testid="poll-option"
        :class="[
          'relative flex w-full items-center gap-2 overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
          selected.includes(option.id)
            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
        ]"
        @click="toggleOption(option.id)"
      >
        <md-ripple />
        <UIcon
          :name="selected.includes(option.id)
            ? (multiple ? 'i-lucide-check-square' : 'i-lucide-check-circle-2')
            : (multiple ? 'i-lucide-square' : 'i-lucide-circle')"
          class="size-4 shrink-0"
        />
        <span class="min-w-0 truncate">{{ option.label }}</span>
      </button>
      <div class="flex justify-end pt-1">
        <md-filled-button
          type="button"
          data-testid="poll-submit"
          :disabled="submitting || !selected.length"
          @click="emit('vote', selected)"
        >
          {{ t('forum.topic.poll.submit') }}
        </md-filled-button>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 自定义元素升级前是普通 inline 元素，先按升级后的几何定住，避免水合时多占一份 flex 间距 */
md-ripple {
  position: absolute;
  inset: 0;
}
</style>
