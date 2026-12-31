<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from '#imports'
import ReviewInspectorTimeline from '../../review/ReviewInspectorTimeline.vue'
import LoadErrorState from '../../../ui/LoadErrorState.vue'
import { useForumInspectionPage } from '../../../../composables/admin/useForumInspection'
import { fetchAdminForumTopicHistory, type AdminForumTopicEvent } from '../../../../features/forum/api/admin'
import { topicEventActions } from '../../../../features/forum/presentation/topicInspection'

const props = defineProps<{ topicId: string }>()
const emit = defineEmits<{ count: [value: number] }>()
const { t, te } = useI18n()
const NS = 'admin.forum.topics.workbench.inspection'
const { rows, total, failed, pending, hasMore, load } = useForumInspectionPage(
  () => props.topicId,
  (page, signal) => fetchAdminForumTopicHistory(props.topicId, page, { signal })
)
watch(total, (value) => { if (value != null) emit('count', value) })

function label(event: AdminForumTopicEvent) {
  return topicEventActions(event).map((action) => {
    const key = `${NS}.actions.${action}`
    return te(key) ? t(key) : t(`${NS}.actions.other`)
  }).join(' · ')
}
</script>

<template>
  <section class="ui-pane-in min-w-0" data-testid="forum-topic-history" role="tabpanel">
    <div v-if="!rows.length && pending && !failed" class="grid gap-4 py-1" aria-busy="true">
      <div v-for="row in 3" :key="row" class="flex gap-3">
        <div class="ef-shimmer mt-1 size-2 shrink-0 rounded-full" />
        <div class="grid flex-1 gap-2">
          <div class="ef-shimmer h-3 w-2/5 rounded" />
          <div class="ef-shimmer h-3 w-4/5 rounded" />
        </div>
      </div>
    </div>
    <ReviewInspectorTimeline
      v-else-if="rows.length || !failed"
      :events="rows" test-prefix="forum-topic-event-" :empty-message="t(`${NS}.noHistory`)"
    >
      <template #action="{ event }">
        {{ label(event) }}
      </template>
      <template #default="{ event }">
        <p>{{ event.operatorName }}</p>
        <p
          v-if="event.detail && !['MODERATE', 'HOME_HIGHLIGHT', 'ACCEPT_ANSWER'].includes(event.action)"
          :class="{ timeline__reason: ['REJECT', 'TAKE_DOWN', 'DELETE'].includes(event.action) }"
        >
          {{ event.detail }}
        </p>
      </template>
    </ReviewInspectorTimeline>
    <LoadErrorState
      v-if="failed" compact :message="t('api.admin.fetchAdminForumTopicHistory')" :pending="pending" @retry="load"
    />
    <md-text-button v-else-if="hasMore" class="mt-2 w-full" :disabled="pending || undefined" @click="load">
      {{ t(`${NS}.more`) }}
    </md-text-button>
  </section>
</template>
