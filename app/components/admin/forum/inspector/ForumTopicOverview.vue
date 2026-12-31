<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import StatusBadge from '../../../ui/StatusBadge.vue'
import AdminForumTopicPoll from '../AdminForumTopicPoll.vue'
import type { AdminForumBoard, AdminForumTopicItem } from '../../../../features/forum/api/admin'
import type { ForumPoll, ForumTopicDetail } from '../../../../features/forum/api/forum'

const props = defineProps<{
  topic: AdminForumTopicItem
  detail: ForumTopicDetail | null
  board?: AdminForumBoard
  poll: ForumPoll | null
  loading: boolean
}>()
const { t } = useI18n()
const WB = 'admin.forum.topics.workbench'
const access = computed(() => props.detail?.topicViewAccess ?? props.detail?.viewAccess)
</script>

<template>
  <section class="grid min-w-0 gap-4 ui-pane-in" data-testid="forum-workbench-info" role="tabpanel">
    <dl class="prop-list">
      <div class="prop-row">
        <dt>
          <UIcon :name="board?.icon || 'i-lucide-messages-square'" class="prop-row__icon" />
          {{ t(`${WB}.info.board`) }}
        </dt>
        <dd class="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5">
          <template v-if="board?.categoryName">
            <span class="font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ board.categoryName }}</span>
            <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          </template>
          <span>{{ topic.boardName }}</span>
        </dd>
      </div>
      <div class="prop-row">
        <dt>
          <UIcon name="i-lucide-file-text" class="prop-row__icon" />
          {{ t(`${WB}.info.type`) }}
        </dt>
        <dd class="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
          <span>{{ t(`admin.forum.topics.drawer.types.${topic.type}`) }}</span>
          <StatusBadge
            v-if="topic.type === 'QUESTION' && detail"
            size="sm"
            :tone="detail.solved ? 'success' : 'info'"
            :label="t(detail.solved ? `${WB}.info.solved` : `${WB}.inspection.open`)"
          />
        </dd>
      </div>
      <div v-if="detail?.labels.length && !detail.contentMasked" class="prop-row prop-row--wrap">
        <dt>
          <UIcon name="i-lucide-tags" class="prop-row__icon" />
          {{ t(`${WB}.info.labels`) }}
        </dt>
        <dd>
          <ul class="work-labels">
            <li
              v-for="label in detail.labels" :key="label.id" class="work-chip [overflow-wrap:anywhere]"
              :class="{ 'work-chip--strong': label.kind === 'TOPIC' }"
            >
              {{ label.kind === 'TOPIC' ? `#${label.name}` : label.name }}
            </li>
          </ul>
        </dd>
      </div>
      <div v-if="access || loading" class="prop-row" :aria-busy="loading && !access || undefined">
        <dt>
          <UIcon name="i-lucide-eye" class="prop-row__icon" />
          {{ t(topic.status === 'PENDING' ? `${WB}.info.publishAccess` : `${WB}.info.viewAccess`) }}
        </dt>
        <dd v-if="access">
          {{ t(`admin.forum.topics.drawer.viewAccess.${access}`) }}
        </dd>
        <dd v-else class="ef-shimmer h-3 w-16 rounded" />
      </div>
    </dl>

    <AdminForumTopicPoll v-if="poll" :poll="poll" />
  </section>
</template>
