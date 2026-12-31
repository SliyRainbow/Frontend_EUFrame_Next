<script setup lang="ts">
/**
 * 浏览历史按天分组：今天 / 昨天 / 更早的日期。每条是作品的小卡片、看的时刻和一个删除按钮。
 *
 * 卡片复用详情页「更多内容」那一张（封面 + 标题 + 作者），不再另造一套；分到哪一天按业务时区算。
 * 删除只发出 remove，由调用方等待服务端确认后更新当前页。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import ContentRecommendationCard from '../content/detail/ContentRecommendationCard.vue'
import { mapContentToRecommendation } from '../../features/content/presentation/feedMappers'
import type { ViewHistoryEntry } from '../../features/recommendation/model/recommendation'
import type { ContentRecommendationItem } from '../../types/content'
import { describeCalendarDay } from '../../utils/relativeTime'

const props = defineProps<{
  entries: ViewHistoryEntry[]
  /** 正在删除的作品 id：按钮置灰，防连点 */
  removing: readonly string[]
}>()

const emit = defineEmits<{
  remove: [articleId: string]
}>()

const { t, locale } = useI18n()

interface HistoryRow {
  item: ContentRecommendationItem
  viewedAt: string
  time: string
}

interface HistoryDay {
  key: string
  label: string
  rows: HistoryRow[]
}

// 列表本身已按时间倒序，同一天的条目必然相邻：顺着走一遍就能分好组
const days = computed<HistoryDay[]>(() => {
  const now = new Date()
  const groups: HistoryDay[] = []
  for (const entry of props.entries) {
    const item = mapContentToRecommendation(entry.content, locale.value)
    const day = describeCalendarDay(entry.viewedAt, t, now)
    if (!item || !day) continue
    let group = groups.at(-1)
    if (group?.key !== day.key) {
      group = { key: day.key, label: day.label, rows: [] }
      groups.push(group)
    }
    group.rows.push({ item, viewedAt: entry.viewedAt, time: day.time })
  }
  return groups
})
</script>

<template>
  <div data-testid="view-history-list" class="space-y-6">
    <section v-for="day in days" :key="day.key" :data-testid="`view-history-day-${day.key}`">
      <h2 class="mb-1 px-2 text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
        {{ day.label }}
      </h2>
      <ul>
        <li
          v-for="row in day.rows"
          :key="row.item.id"
          :data-testid="`view-history-entry-${row.item.id}`"
          class="flex items-center gap-2 rounded-[var(--md-sys-shape-large)] p-2 transition hover:bg-[var(--md-sys-color-surface-container-low)]"
        >
          <ContentRecommendationCard class="min-w-0 flex-1" :item="row.item" />
          <div class="flex shrink-0 flex-col items-end gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span class="hidden sm:inline">{{ t(`home.types.${row.item.type.toLowerCase()}`) }}</span>
            <time :datetime="row.viewedAt">{{ row.time }}</time>
          </div>
          <md-icon-button
            type="button"
            :data-testid="`view-history-remove-${row.item.id}`"
            :aria-label="t('account.history.remove')"
            :title="t('account.history.remove')"
            :disabled="removing.includes(row.item.id) || undefined"
            @click="emit('remove', row.item.id)"
          >
            <UIcon name="i-lucide-x" class="size-4" />
          </md-icon-button>
        </li>
      </ul>
    </section>
  </div>
</template>
