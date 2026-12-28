<script setup lang="ts" generic="T extends { id: string; createdAt: string }">
import { useI18n } from '#imports'
import ReviewEmptyState from './ReviewEmptyState.vue'
import { formatBusinessTimestamp } from '../../../utils/dateTime'

defineProps<{ events: T[]; testPrefix: string; emptyMessage: string }>()
const { locale } = useI18n()
</script>

<template>
  <ReviewEmptyState
    v-if="!events.length"
    data-testid="review-history-empty"
    icon="i-lucide-history"
    :message="emptyMessage"
  />
  <ol v-else class="timeline">
    <li v-for="event in events" :key="event.id" :data-testid="testPrefix + event.id">
      <span class="timeline__dot" />
      <div class="timeline__content">
        <div>
          <strong><slot name="action" :event="event" /></strong>
          <time :datetime="event.createdAt">{{ formatBusinessTimestamp(event.createdAt, { locale, preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' }) }}</time>
        </div>
        <slot :event="event" />
      </div>
    </li>
  </ol>
</template>

<style scoped>
.timeline {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.timeline li {
  position: relative;
  margin-left: 5px;
  padding: 0 0 16px 16px;
  border-left: 1px solid var(--md-sys-color-outline-variant);
}

.timeline li:last-child {
  padding-bottom: 0;
}

.timeline__dot {
  position: absolute;
  top: 4px;
  left: -4.5px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--md-sys-color-primary);
}

.timeline__content {
  overflow-wrap: anywhere;
}

.timeline__content > div {
  flex-wrap: wrap;
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.timeline time {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 10.5px;
  white-space: nowrap;
}

.timeline :deep(p) {
  margin: 4px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  line-height: 1.5;
}

.timeline :deep(.timeline__reason) {
  color: var(--md-sys-color-error);
}
</style>
