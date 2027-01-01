<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import StatusBadge, { type StatusTone } from '../../ui/StatusBadge.vue'
import ReviewInspectorPanel from '../review/ReviewInspectorPanel.vue'
import ReviewInspectorTabs from '../review/ReviewInspectorTabs.vue'
import ForumTopicOverview from './inspector/ForumTopicOverview.vue'
import ForumTopicHistory from './inspector/ForumTopicHistory.vue'
import { useImageLightbox } from '../../../composables/ui/useImageLightbox'
import { countVisibleTopicCharacters } from '../../../features/forum/presentation/topicInspection'
import type { AdminForumBoard, AdminForumTopicItem, AdminForumTopicStatus } from '../../../features/forum/api/admin'
import type { ForumTopicDetail } from '../../../features/forum/api/forum'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import { safeImageUrl } from '../../../utils/safeUrl'

type Tab = 'overview' | 'history'
const props = defineProps<{
  topic: AdminForumTopicItem
  detail: ForumTopicDetail | null
  board?: AdminForumBoard
  body: HTMLElement | null
  queueRemaining: number | null
  loading: boolean
  embedded: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const WB = 'admin.forum.topics.workbench'
const { openImageLightbox } = useImageLightbox()
const avatarFailed = ref(false)
const activeTab = ref<Tab>('overview')
const historyCount = ref<number>()
const bodyLength = ref(0)
const readable = computed(() => !!props.detail?.accessible && !props.detail.contentMasked
  && props.topic.status !== 'DELETED' && props.detail.status !== 'DRAFT')
const poll = computed(() => readable.value ? props.detail?.poll ?? null : null)
const historyKey = computed(() => [props.topic.status, props.topic.pinnedScope, props.topic.featured, props.topic.locked].join(':'))
const tabs = computed(() => [
  { key: 'overview' as const, label: t(`${WB}.tabs.overview`), testId: 'forum-inspector-tab-overview' },
  { key: 'history' as const, label: t(`${WB}.tabs.history`), testId: 'forum-inspector-tab-history', count: historyCount.value || undefined }
])
// 帖子状态或布局变化会卸载历史面板，清除旧计数以免在概览中重新请求。
watch([historyKey, () => props.embedded, open], () => {
  historyCount.value = undefined
})
// 在正文渲染后统计展示的普通文字。
watch([() => props.body, () => props.detail?.contentHtml, readable], ([body, content, canRead]) => {
  bodyLength.value = canRead && content?.trim() ? countVisibleTopicCharacters(body) : 0
}, { immediate: true, flush: 'post' })

const displayTitle = computed(() => props.detail?.title || props.topic.title)
const displayAuthorId = computed(() => props.detail?.author.id || props.topic.authorId)
const displayAuthorName = computed(() => props.detail?.author.displayName || props.topic.authorName)
const authorAvatar = computed(() => avatarFailed.value ? '' : safeImageUrl(props.detail?.author.avatarUrl || ''))
const resolvedCover = computed(() => props.detail?.contentMasked ? '' : safeImageUrl(props.detail?.coverImage ?? props.topic.coverImage ?? ''))

const createdAt = computed(() => props.detail?.createdAt || props.topic.createdAt)
const formattedDate = computed(() => formatBusinessTimestamp(createdAt.value, {
  locale: locale.value,
  preset: 'shortDateTime',
  emptyFallback: '',
  invalidFallback: 'raw'
}))
const formattedLength = computed(() => new Intl.NumberFormat(locale.value).format(bodyLength.value))
const primaryBadges = computed(() => {
  const badges = [{
    key: 'status',
    tone: statusTone(props.topic.status),
    label: t(`admin.forum.topics.status.${props.topic.status}`)
  }]
  if (props.topic.featured) {
    badges.push({ key: 'featured', tone: 'warning', label: t('admin.forum.topics.actions.featuredBadge') })
  }
  return badges
})

function statusTone(value: AdminForumTopicStatus): StatusTone {
  if (value === 'PUBLISHED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'REJECTED') return 'danger'
  return 'neutral'
}

function previewCover() {
  if (!resolvedCover.value) return
  openImageLightbox({
    title: displayTitle.value || t(`${WB}.info.coverTitle`),
    images: [{
      id: `forum-cover-${props.topic.id}`,
      src: resolvedCover.value,
      alt: displayTitle.value || t(`${WB}.info.coverTitle`)
    }]
  })
}
</script>

<template>
  <ReviewInspectorPanel
    v-model:open="open"
    data-testid="forum-workbench-inspector"
    :embedded="embedded"
    :title="t(`${WB}.inspectorToggle`)"
    :close-label="t(`${WB}.closeInspector`)"
    :cover-url="resolvedCover"
    :cover-label="t(`${WB}.info.coverTitle`)"
    cover-test-id="forum-workbench-cover"
    @preview-cover="previewCover"
  >
    <template v-if="embedded" #headerActions>
      <StatusBadge
        v-for="badge in primaryBadges"
        :key="badge.key"
        size="sm"
        :tone="badge.tone"
        :label="badge.label"
        :data-testid="badge.key === 'status' ? 'forum-workbench-status' : undefined"
      />
    </template>

    <h3 v-if="embedded" class="m-0 text-lg font-semibold leading-snug [overflow-wrap:anywhere]" data-testid="forum-inspector-title">
      {{ displayTitle }}
    </h3>

    <header class="inspector-header" data-testid="forum-workbench-author">
      <NuxtLink
        v-if="displayAuthorId"
        :to="`/admin/users/${displayAuthorId}`"
        target="_blank"
        class="inspector-author group no-underline"
      >
        <div class="author-avatar">
          <img
            v-if="authorAvatar"
            loading="lazy"
            decoding="async"
            :src="authorAvatar"
            alt=""
            @error="avatarFailed = true"
          >
          <template v-else>{{ displayAuthorName.slice(0, 1).toUpperCase() }}</template>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <strong :title="displayAuthorName" class="truncate text-[13.5px] font-bold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">
              {{ displayAuthorName }}
            </strong>
            <span
              v-if="detail?.author.level"
              class="shrink-0 rounded-full bg-[var(--md-sys-color-secondary-container)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--md-sys-color-on-secondary-container)]"
            >
              {{ t(`${WB}.author.level`, { level: detail.author.level }) }}
            </span>
            <UIcon
              name="i-lucide-arrow-up-right"
              class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-colors group-hover:text-[var(--md-sys-color-primary)]"
            />
          </div>
          <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <time v-if="createdAt" :datetime="createdAt" class="tabular-nums">{{ formattedDate }}</time>
            <span v-if="bodyLength" class="whitespace-nowrap">
              <span v-if="createdAt" aria-hidden="true">· </span>{{ t(`${WB}.inspection.characters`, { count: formattedLength }) }}
            </span>
            <StatusBadge
              v-if="detail?.authorBanned"
              size="sm"
              tone="danger"
              :label="t('admin.users.status.banned')"
            />
          </div>
        </div>
      </NuxtLink>

      <div v-else class="inspector-author">
        <div class="author-avatar">
          {{ displayAuthorName.slice(0, 1).toUpperCase() }}
        </div>
        <div class="min-w-0 flex-1">
          <strong :title="displayAuthorName" class="block truncate text-[13.5px] font-bold text-[var(--md-sys-color-on-surface)]">{{ displayAuthorName }}</strong>
          <time v-if="createdAt" :datetime="createdAt" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formattedDate }}</time>
        </div>
      </div>

      <div
        v-if="!embedded || topic.pinnedScope !== 'NONE' || topic.locked"
        class="inspector-header__badges max-w-1/2"
      >
        <template v-if="!embedded">
          <StatusBadge
            v-for="badge in primaryBadges"
            :key="badge.key"
            size="sm"
            :tone="badge.tone"
            :label="badge.label"
            :data-testid="badge.key === 'status' ? 'forum-workbench-status' : undefined"
          />
        </template>
        <div v-if="topic.pinnedScope !== 'NONE' || topic.locked" class="flex flex-wrap justify-end gap-1.5">
          <StatusBadge
            v-if="topic.pinnedScope !== 'NONE'"
            size="sm"
            tone="info"
            :label="t(`admin.forum.topics.pinScopes.${topic.pinnedScope}`)"
          />
          <StatusBadge
            v-if="topic.locked"
            size="sm"
            tone="neutral"
            :label="t('admin.forum.topics.actions.lockedBadge')"
          />
        </div>
      </div>
    </header>

    <StatusBadge
      v-if="queueRemaining"
      class="justify-self-start"
      size="sm"
      tone="warning"
      :label="t(`${WB}.queueRemaining`, { count: queueRemaining })"
    />

    <ReviewInspectorTabs v-model="activeTab" :items="tabs" :label="t(`${WB}.inspectorToggle`)" />
    <ForumTopicOverview
      v-show="activeTab === 'overview'"
      :aria-label="t(`${WB}.tabs.overview`)"
      :topic="topic"
      :detail="detail"
      :poll="poll"
      :board="board"
      :loading="loading"
    />
    <ForumTopicHistory
      v-if="activeTab === 'history' || historyCount != null"
      v-show="activeTab === 'history'"
      :key="historyKey"
      :aria-label="t(`${WB}.tabs.history`)"
      :topic-id="topic.id"
      @count="historyCount = $event"
    />
  </ReviewInspectorPanel>
</template>
