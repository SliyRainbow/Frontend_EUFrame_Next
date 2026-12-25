<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useI18n } from '#imports'
import { vImageFailure } from '../../../utils/imageFailure'
import IconButton from '../../ui/IconButton.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import StatusBadge, { type StatusTone } from '../../ui/StatusBadge.vue'

interface ReviewBadge {
  label: string
  tone: StatusTone
  testId?: string
}

export interface ReviewListEntry {
  id: string
  title: string
  coverUrl?: string | null
  summary?: string | null
  scale?: string | null
  flags?: ReviewBadge[]
  category: string
  status: ReviewBadge
  revision?: string | null
  authorId: string
  authorName: string
  authorDetail?: string
  date: string
  actionTestId: string
}

const props = defineProps<{
  rows: ReviewListEntry[]
  pending: boolean
  disabled?: boolean
  queue: boolean
  categoryLabel: string
  statusLabel: string
  dateLabel: string
  emptyText: string
}>()
const emit = defineEmits<{ open: [id: string] }>()
const { t, locale } = useI18n()
const actionLabel = computed(() => t(props.queue ? 'admin.content.actions.review' : 'admin.content.actions.open'))
const columns = computed<AdminTableColumn[]>(() => [
  ...(props.queue ? [] : [{ key: 'id', label: t('admin.content.columns.id'), width: '5rem' }]),
  { key: 'title', label: t('admin.content.columns.title') },
  { key: 'category', label: props.categoryLabel, width: '7.5rem' },
  { key: 'status', label: props.statusLabel, width: '8.5rem' },
  { key: 'author', label: t('admin.content.columns.author'), width: '9.5rem' },
  { key: 'date', label: props.dateLabel, width: '10.5rem' },
  { key: 'actions', label: t('admin.content.columns.actions'), align: 'right', width: '7rem' }
])
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }))
const failedCovers = reactive(new Set<string>())
watch(() => props.rows, () => failedCovers.clear())

function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.value.format(date)
}
</script>

<template>
  <DataTable
    class="review-list"
    :columns="columns"
    :rows="rows"
    :loading="pending && !rows.length"
    :refreshing="pending && rows.length > 0"
    :empty-text="emptyText"
    :mobile-card="false"
  >
    <template #cell-id="{ row }">
      <span class="block truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]" :title="row.id">#{{ row.id }}</span>
    </template>
    <template #cell-title="{ row }">
      <div class="flex items-center gap-3">
        <img
          v-if="row.coverUrl && !failedCovers.has(row.coverUrl)"
          v-image-failure="url => failedCovers.add(url)"
          class="review-list__cover h-12 w-20 shrink-0 rounded-lg bg-[var(--md-sys-color-surface-container)] object-cover"
          :src="row.coverUrl"
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
        >
        <div class="min-w-0 space-y-0.5">
          <p class="line-clamp-2 font-semibold [overflow-wrap:anywhere]" :title="row.title">{{ row.title }}</p>
          <div v-if="row.scale || row.summary || row.flags?.length" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span v-if="row.scale" class="inline-flex items-center gap-1" :data-testid="`${queue ? 'queue' : 'work'}-literature-scale-${row.id}`">
              <UIcon name="i-lucide-book-open-text" class="size-3 shrink-0" />
              {{ row.scale }}
            </span>
            <span v-if="row.summary" class="truncate">{{ row.summary }}</span>
            <StatusBadge v-for="flag in row.flags" :key="flag.label" size="sm" :tone="flag.tone" :label="flag.label" />
          </div>
        </div>
      </div>
    </template>
    <template #cell-category="{ row }">
      <StatusBadge size="sm" class="max-w-full" :title="row.category">
        <span class="truncate">{{ row.category }}</span>
      </StatusBadge>
    </template>
    <template #cell-status="{ row }">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge size="sm" :tone="row.status.tone" :label="row.status.label" :data-testid="row.status.testId" />
        <span v-if="row.revision" class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :data-testid="`work-revision-${row.id}`">{{ row.revision }}</span>
      </div>
    </template>
    <template #cell-author="{ row }">
      <NuxtLink
        v-if="row.authorId"
        :to="`/admin/users/${row.authorId}`"
        :title="row.authorDetail || row.authorName"
        class="review-list__author inline-flex max-w-full flex-col justify-center rounded-md no-underline hover:text-[var(--md-sys-color-primary)]"
      >
        <span class="flex items-center gap-1 font-medium">
          <UIcon name="i-lucide-user-round" class="review-list__author-icon size-4 shrink-0" />
          <span class="truncate">{{ row.authorName }}</span>
        </span>
        <span v-if="row.authorDetail" class="review-list__account truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.authorDetail }}</span>
      </NuxtLink>
      <span v-else class="block truncate">{{ row.authorName }}</span>
    </template>
    <template #cell-date="{ row }">
      <time :datetime="row.date" :title="dateLabel" class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ formatDate(row.date) }}</time>
    </template>
    <template #cell-actions="{ row }">
      <IconButton
        variant="standard"
        class="review-list__open"
        :data-testid="row.actionTestId"
        :label="`${actionLabel} ${row.title}`"
        :title="`${actionLabel} ${row.title}`"
        :disabled="disabled"
        @click="emit('open', row.id)"
      >
        <span>{{ actionLabel }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" aria-hidden="true" />
      </IconButton>
    </template>
  </DataTable>
</template>

<style scoped>
.review-list {
  container: review-list / inline-size;
}
.review-list :deep(table) {
  table-layout: fixed;
}
.review-list :deep(th),
.review-list :deep(.ui-table__row > td) {
  padding-inline: 0.75rem;
}
.review-list :deep(.ui-table__row > td) { height: 4rem; }
.review-list__author {
  min-height: 2.5rem;
}
.review-list__author-icon { display: none; }
.review-list__open {
  width: auto;
  padding-inline: 0.625rem;
  gap: 0.25rem;
  font-weight: 500;
  color: var(--md-sys-color-primary);
}

/* 侧栏折叠会改变列表的可用宽度，按表格容器而非视口切换行布局。 */
@container review-list (width < 64rem) {
  .review-list :deep(table),
  .review-list :deep(tbody),
  .review-list :deep(.admin-data-table__status-row),
  .review-list :deep(.admin-data-table__status-row > td) {
    display: block;
  }
  .review-list :deep(thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .review-list :deep(.ui-table__row) {
    display: grid;
    position: relative;
    grid-template-columns: auto minmax(0, 1fr) auto minmax(9rem, 24%);
    gap: 0.375rem 0.5rem;
    align-items: center;
    padding: 0.875rem 2.5rem 0.875rem 1rem;
  }
  .review-list :deep(.ui-table__row > td) {
    width: auto !important;
    min-width: 0 !important;
    height: auto;
    padding: 0;
  }
  .review-list :deep([data-column="title"]) { grid-area: 1 / 1 / 2 / 4; }
  .review-list :deep([data-column="category"]) { grid-area: 2 / 1; max-width: 10rem; }
  .review-list :deep([data-column="status"]) { grid-area: 2 / 2; }
  .review-list :deep([data-column="id"]) { grid-area: 2 / 3; max-width: 6rem; }
  .review-list :deep([data-column="author"]) { grid-area: 1 / 4; text-align: right; }
  .review-list :deep([data-column="date"]) { grid-area: 2 / 4; text-align: right; }
  .review-list :deep([data-column="actions"]) { position: absolute; inset: 0; }
  .review-list__open {
    width: 100%;
    height: 100%;
    justify-content: flex-end;
    border-radius: 0;
    color: var(--md-sys-color-on-surface-variant);
    outline-offset: -2px;
  }
  .review-list__open:hover:not(:disabled) { background: transparent; }
  .review-list__open > span { display: none; }
  .review-list__author { position: relative; z-index: 1; }
}

@container review-list (width < 36rem) {
  .review-list :deep(.ui-table__row) {
    display: flex;
    flex-wrap: wrap;
    row-gap: 0;
    padding: 0.75rem 2.25rem 0.25rem 0.875rem;
  }
  .review-list :deep([data-column="title"]) { flex-basis: 100%; margin-bottom: 0.375rem; }
  .review-list :deep([data-column="category"]) { max-width: 35%; }
  .review-list :deep([data-column="status"]) { flex: 1 0 min-content; }
  .review-list :deep([data-column="id"]) { order: 1; max-width: 24%; }
  /* 作者和日期共用末行，避免长账号占用状态的空间。 */
  .review-list :deep(.ui-table__row)::after { content: ''; order: 2; flex-basis: 100%; }
  .review-list :deep([data-column="author"]) { order: 3; flex: 1; text-align: left; }
  .review-list :deep([data-column="date"]) { order: 3; }
  .review-list__cover { width: 4.5rem; height: 2.75rem; }
  .review-list__author { font-size: 0.8125rem; color: var(--md-sys-color-on-surface-variant); }
  .review-list__author-icon { display: block; }
  .review-list__account { display: none; }
}
</style>
