<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from '#imports'
import type { ForumPoll } from '../../../features/forum/api/forum'

const props = defineProps<{ poll: ForumPoll }>()
const { t, locale } = useI18n()
const NS = 'admin.forum.topics.workbench.poll'
const headingId = useId()
const totalVotes = computed(() => props.poll.options.reduce((sum, item) => sum + Math.max(0, item.voteCount), 0))
const hasVotes = computed(() => totalVotes.value > 0)
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const percentFormat = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }))
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }))
const deadline = computed(() => {
  if (!props.poll.endAt) return props.poll.ended ? t(`${NS}.ended`) : ''
  const date = new Date(props.poll.endAt)
  if (Number.isNaN(date.getTime())) return props.poll.ended ? t(`${NS}.ended`) : ''
  return t(props.poll.ended ? `${NS}.endedAt` : `${NS}.endsAt`, { date: dateFormat.value.format(date) })
})

const multiple = computed(() => props.poll.kind === 'MULTIPLE')
const summary = computed(() => {
  if (!hasVotes.value) return t(`${NS}.optionCount`, { count: props.poll.options.length })
  const count = numberFormat.value.format(props.poll.voterCount)
  return multiple.value
    ? t(`${NS}.votersAndVotes`, { count, votes: numberFormat.value.format(totalVotes.value) })
    : t(`${NS}.voters`, { count })
})

const options = computed(() => props.poll.options.map((option, index) => {
  const count = Math.max(0, option.voteCount)
  const share = hasVotes.value ? count / totalVotes.value : 0
  return {
    id: option.id,
    label: option.label,
    letter: String.fromCharCode(65 + index),
    votes: numberFormat.value.format(count),
    share,
    percent: percentFormat.value.format(share)
  }
}))
</script>

<template>
  <section class="forum-review-poll" :aria-labelledby="headingId" data-testid="forum-workbench-poll">
    <header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 :id="headingId" class="m-0 flex items-center gap-2 text-sm font-semibold">
        <UIcon name="i-lucide-chart-no-axes-column" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        {{ t(`${NS}.kinds.${poll.kind}`) }}
      </h3>
      <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ summary }}</span>
    </header>

    <ol class="m-0 grid list-none gap-3 p-0">
      <li v-for="option in options" :key="option.id" class="poll-option">
        <span class="poll-option__letter" aria-hidden="true">{{ option.letter }}</span>
        <span class="min-w-0 text-[13px] [overflow-wrap:anywhere]">{{ option.label }}</span>
        <div v-if="hasVotes" class="poll-option__tally">
          <span>{{ t(`${NS}.votes`, { count: option.votes }) }}</span>
          <strong>{{ option.percent }}</strong>
        </div>
        <div v-if="hasVotes" class="poll-option__track" aria-hidden="true">
          <div class="poll-option__fill" :style="{ width: `${option.share * 100}%` }" />
        </div>
      </li>
    </ol>

    <footer v-if="deadline || (multiple && hasVotes)" class="grid gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      <div v-if="deadline" class="flex items-center gap-2">
        <UIcon name="i-lucide-clock" class="size-4 shrink-0" />
        <time v-if="poll.endAt" :datetime="poll.endAt">{{ deadline }}</time>
        <span v-else>{{ deadline }}</span>
      </div>
      <p v-if="multiple && hasVotes" class="m-0">
        {{ t(`${NS}.voteShare`) }}
      </p>
    </footer>
  </section>
</template>

<style scoped>
.forum-review-poll {
  display: grid;
  min-width: 0;
  gap: 12px;
}

.poll-option {
  display: grid;
  min-width: 0;
  grid-template-columns: 22px minmax(0, 1fr);
  align-items: start;
  gap: 6px 8px;
  line-height: 22px;
}

.poll-option:has(.poll-option__tally) {
  grid-template-columns: 22px minmax(0, 1fr) auto;
}

.poll-option__letter {
  display: grid;
  height: 22px;
  place-items: center;
  border-radius: var(--md-sys-shape-extra-small, 4px);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 11px;
  font-weight: 600;
}

.poll-option__tally {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.poll-option__tally strong {
  min-width: 5ch;
  text-align: right;
  color: var(--md-sys-color-on-surface);
  font-weight: 600;
}

.poll-option__track,
.poll-option__fill {
  height: 5px;
  border-radius: 9999px;
}

.poll-option__track {
  grid-column: 2 / -1;
  background: var(--md-sys-color-surface-container-highest);
}

.poll-option__fill {
  background: var(--md-sys-color-primary);
  transition: width var(--ui-duration-standard, 240ms) var(--md-motion-emphasized);
}

@media (prefers-reduced-motion: reduce) {
  .poll-option__fill {
    transition: none;
  }
}
</style>
