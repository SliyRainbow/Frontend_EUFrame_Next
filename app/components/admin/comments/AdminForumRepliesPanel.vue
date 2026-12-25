<script setup lang="ts">
/**
 * 帖子评论治理面板（挂载于 `/admin/comments?scope=forum`）：
 * 跨帖巡检社区讨论主楼与楼中楼回复，支持按状态（可见 / 已删除）、关键词、指定帖子或作者快速筛查，
 * 并支持标记/取消精彩回复及填写审计原因删除违规回帖（已被采纳的最佳回答保持保护不可直接删）。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import SmileyText from '../../shared/SmileyText.vue'
import EvaluationPhotos from '../../commerce/EvaluationPhotos.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import AdminUserAvatar from '../AdminUserAvatar.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  deleteAdminForumReply,
  fetchAdminForumReplies,
  highlightAdminForumReply,
  type AdminForumReplyItem,
  type AdminForumReplyStatus
} from '../../../features/forum/api/admin'
import { isValidId, routeParamId } from '../../../utils/id'

const props = withDefaults(defineProps<{
  syncQuery?: boolean
}>(), {
  syncQuery: true
})

const NS = 'admin.forumReplies'
const PAGE_SIZE = 20
const STATUS_TABS: readonly AdminForumReplyStatus[] = ['PUBLISHED', 'DELETED']
const DELETE_REASON_PRESETS = ['abuse', 'advertising', 'flooding', 'offTopic', 'illegal'] as const
const DELETE_REASON_MAX = 500

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()

function parseStatusQuery(raw: unknown): AdminForumReplyStatus {
  const value = typeof raw === 'string' ? raw.trim().toUpperCase() : ''
  return value === 'DELETED' ? 'DELETED' : 'PUBLISHED'
}

function queryId(key: 'topicId' | 'userId'): string {
  if (!props.syncQuery) return ''
  const value = routeParamId(route.query[key] as string | string[] | undefined)
  return isValidId(value) ? value : ''
}

const status = ref<AdminForumReplyStatus>(
  props.syncQuery ? parseStatusQuery(route.query.status) : 'PUBLISHED'
)
const keywordInput = ref(
  props.syncQuery ? routeParamId(route.query.keyword as string | undefined) : ''
)
const keyword = ref(keywordInput.value)
const topicId = ref(queryId('topicId'))
const userId = ref(queryId('userId'))

const rememberedTopicTitles = ref<Record<string, string>>({})
const rememberedUserNames = ref<Record<string, string>>({})

const rows = ref<AdminForumReplyItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)
const deleting = ref<AdminForumReplyItem | null>(null)
const shownDeleting = ref<AdminForumReplyItem | null>(null)
const deleteReason = ref('')

const { sessionKey } = useAuthSession()
const reads = useRequestScope(() =>
  JSON.stringify([sessionKey.value, status.value, keyword.value, topicId.value, userId.value])
)
const writes = useRequestScope(sessionKey)

watch(sessionKey, () => {
  rows.value = []
  page.value = 1
  totalPages.value = 0
  totalElements.value = 0
  pending.value = false
  loadFailed.value = false
  busyId.value = null
  deleting.value = null
  keyword.value = ''
  keywordInput.value = ''
}, { flush: 'sync' })

watch(deleting, target => {
  if (!target) return
  shownDeleting.value = target
  deleteReason.value = ''
})

const tabs = computed<AdminToolbarTab[]>(() =>
  STATUS_TABS.map(key => ({
    key,
    label: t(`${NS}.tabs.${key}`)
  }))
)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'reply', label: t(`${NS}.columns.reply`) },
  { key: 'author', label: t(`${NS}.columns.author`), width: '13.5rem' },
  { key: 'topic', label: t(`${NS}.columns.topic`), width: '26%' },
  { key: 'createdAt', label: t(`${NS}.columns.createdAt`), width: '9.5rem' },
  status.value === 'DELETED'
    ? { key: 'deletion', label: t(`${NS}.columns.deletion`), width: '15rem' }
    : { key: 'actions', label: t(`${NS}.columns.actions`), width: '13rem', align: 'right' }
])

const topicFilterLabel = computed(() => {
  const title = rememberedTopicTitles.value[topicId.value]
  return t(`${NS}.filters.topic`, { name: title || `#${topicId.value}` })
})

const userFilterLabel = computed(() => {
  const name = rememberedUserNames.value[userId.value]
  return t(`${NS}.filters.user`, { name: name || `UID ${userId.value}` })
})

function rememberLabels(items: AdminForumReplyItem[]) {
  const nextTopics = { ...rememberedTopicTitles.value }
  const nextUsers = { ...rememberedUserNames.value }
  for (const item of items) {
    if (item.topicTitle) nextTopics[item.topicId] = item.topicTitle
    if (item.authorName) nextUsers[item.authorId] = item.authorName
  }
  rememberedTopicTitles.value = nextTopics
  rememberedUserNames.value = nextUsers
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function syncQueryToRoute() {
  if (!props.syncQuery || !router?.replace) return
  void router.replace({
    query: {
      ...route.query,
      scope: 'forum',
      status: status.value === 'PUBLISHED' ? undefined : status.value.toLowerCase(),
      keyword: keyword.value || undefined,
      topicId: topicId.value || undefined,
      userId: userId.value || undefined
    }
  })
}

function fetchPage(pageNumber: number, signal: AbortSignal) {
  return fetchAdminForumReplies({
    status: status.value,
    topicId: topicId.value || undefined,
    userId: userId.value || undefined,
    keyword: keyword.value || undefined,
    page: pageNumber,
    size: PAGE_SIZE
  }, { signal })
}

async function load(nextPage = page.value) {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    let result = await fetchPage(nextPage, request.signal)
    if (!request.current()) return
    if (result.content.length === 0 && result.totalPages > 0 && nextPage > result.totalPages) {
      result = await fetchPage(result.totalPages, request.signal)
    }
    if (!request.current()) return
    rows.value = result.content
    rememberLabels(result.content)
    page.value = result.number + 1
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function applyFilters() {
  syncQueryToRoute()
  void load(1)
}

function switchStatus(next: string) {
  const parsed = parseStatusQuery(next)
  if (status.value === parsed) return
  status.value = parsed
  applyFilters()
}

function search(value: string) {
  keyword.value = value.trim()
  applyFilters()
}

function filterBy(key: 'topicId' | 'userId', value: string, label?: string) {
  if (key === 'topicId') {
    if (value && label) rememberedTopicTitles.value = { ...rememberedTopicTitles.value, [value]: label }
    topicId.value = value
  } else {
    if (value && label) rememberedUserNames.value = { ...rememberedUserNames.value, [value]: label }
    userId.value = value
  }
  applyFilters()
}

function topicLink(row: AdminForumReplyItem): string {
  return `/community/topic/${encodeURIComponent(row.topicId)}`
}

function formatTime(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

async function toggleHighlight(row: AdminForumReplyItem) {
  if (busyId.value) return
  const next = !row.highlighted
  const request = writes.begin()
  busyId.value = row.id
  try {
    await highlightAdminForumReply(row.id, next, { signal: request.signal })
    if (!request.current()) return
    row.highlighted = next
    feedback.success(t(next ? `${NS}.highlightedToast` : `${NS}.unhighlightedToast`))
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function fillDeletePreset(preset: string) {
  deleteReason.value = t(`${NS}.deleteDialog.presets.${preset}`)
}

async function confirmDelete() {
  const target = deleting.value
  const reason = deleteReason.value.trim()
  if (!target || !reason || busyId.value) return
  const request = writes.begin()
  busyId.value = target.id
  try {
    await deleteAdminForumReply(target.id, reason, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${NS}.deletedToast`))
    if (deleting.value === target) deleting.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

onMounted(() => { void load(1) })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-forum-replies-panel" class="space-y-4">
    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-forum-replies-toolbar"
        :tabs="tabs"
        :active-key="status"
        :tabs-label="t(`${NS}.tabsLabel`)"
        :pending="pending"
        searchable
        :search-value="keywordInput"
        :search-placeholder="t(`${NS}.searchPlaceholder`)"
        @update:active-key="switchStatus"
        @update:search-value="keywordInput = $event"
        @search="search"
      >
        <template v-if="topicId || userId" #filters>
          <span class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-filter" class="size-3.5" />
            {{ t(`${NS}.filters.label`) }}
          </span>
          <md-chip-set data-testid="admin-forum-replies-filters" :aria-label="t(`${NS}.filters.label`)">
            <md-input-chip
              v-if="topicId"
              data-testid="admin-forum-replies-filter-topic"
              :label="topicFilterLabel"
              remove-only
              :aria-label-remove="t(`${NS}.filters.remove`)"
              @remove.prevent="filterBy('topicId', '')"
            />
            <md-input-chip
              v-if="userId"
              data-testid="admin-forum-replies-filter-user"
              :label="userFilterLabel"
              remove-only
              :aria-label-remove="t(`${NS}.filters.remove`)"
              @remove.prevent="filterBy('userId', '')"
            />
          </md-chip-set>
        </template>
      </AdminListToolbar>

      <LoadErrorState
        v-if="loadFailed && !rows.length"
        compact
        :message="t('admin.common.operationFailed')"
        :pending="pending"
        @retry="load()"
      />

      <DataTable
        v-else
        data-testid="admin-forum-replies-table"
        :columns="columns"
        :rows="rows"
        :loading="pending && !rows.length"
        :refreshing="pending && rows.length > 0"
        :empty-text="t(`${NS}.empty.${status}`)"
        :row-key="row => (row as AdminForumReplyItem).id"
      >
        <template #cell-reply="{ row }">
          <div class="min-w-0 space-y-1.5 py-1.5" :data-reply-id="(row as AdminForumReplyItem).id">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center rounded-md bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ (row as AdminForumReplyItem).floorNo != null
                  ? t(`${NS}.floorBadge`, { floor: (row as AdminForumReplyItem).floorNo })
                  : t(`${NS}.subReplyBadge`) }}
              </span>
              <StatusBadge
                v-if="(row as AdminForumReplyItem).accepted"
                size="sm"
                tone="success"
                :label="t(`${NS}.acceptedBadge`)"
              />
              <StatusBadge
                v-if="(row as AdminForumReplyItem).highlighted"
                size="sm"
                tone="warning"
                :label="t(`${NS}.highlightedBadge`)"
              />
            </div>

            <div v-if="(row as AdminForumReplyItem).parentReplyId" class="reply-thread">
              <div class="reply-thread__context">
                <span class="reply-thread__spine" aria-hidden="true" />
                <span class="reply-thread__quote">
                  <span
                    v-if="(row as AdminForumReplyItem).parentFloorNo != null"
                    class="shrink-0 font-mono text-[11px] text-[var(--md-sys-color-outline)]"
                  >{{ t(`${NS}.parentFloorRef`, { floor: (row as AdminForumReplyItem).parentFloorNo }) }}</span>
                  <span
                    v-if="(row as AdminForumReplyItem).parentAuthorName"
                    class="shrink-0 font-medium text-[var(--md-sys-color-on-surface-variant)]"
                  >@{{ (row as AdminForumReplyItem).parentAuthorName }}</span>
                  <span
                    v-if="(row as AdminForumReplyItem).parentExcerpt"
                    class="min-w-0 truncate text-[var(--md-sys-color-outline)]"
                  >
                    <SmileyText :text="(row as AdminForumReplyItem).parentExcerpt!" />
                  </span>
                  <span
                    v-else-if="(row as AdminForumReplyItem).parentDeleted"
                    class="italic text-[var(--md-sys-color-outline)]"
                  >
                    {{ t(`${NS}.parentDeleted`) }}
                  </span>
                  <span
                    v-else
                    class="truncate text-[var(--md-sys-color-outline)]"
                  >
                    {{ t(`${NS}.parentFallback`, { id: (row as AdminForumReplyItem).parentReplyId }) }}
                  </span>
                  <StatusBadge
                    v-if="(row as AdminForumReplyItem).parentDeleted && (row as AdminForumReplyItem).parentExcerpt"
                    size="sm"
                    tone="danger"
                    :label="t(`${NS}.tabs.DELETED`)"
                  />
                </span>
              </div>
            </div>

            <p
              v-if="(row as AdminForumReplyItem).content"
              class="m-0 line-clamp-3 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]"
            >
              <span
                v-if="(row as AdminForumReplyItem).replyToAuthorName"
                class="mr-1.5 font-medium text-[var(--md-sys-color-primary)]"
              >{{ t(`${NS}.replyToUser`, { name: `@${(row as AdminForumReplyItem).replyToAuthorName}` }) }}：</span>
              <SmileyText :text="(row as AdminForumReplyItem).content" />
            </p>
            <p
              v-else-if="(row as AdminForumReplyItem).imageUrls.length > 0"
              class="m-0 text-xs italic text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ t(`${NS}.imageOnly`, { count: (row as AdminForumReplyItem).imageUrls.length }) }}
            </p>

            <EvaluationPhotos
              v-if="(row as AdminForumReplyItem).imageUrls.length > 0"
              :urls="(row as AdminForumReplyItem).imageUrls"
            />

            <div
              v-if="(row as AdminForumReplyItem).reactionCount > 0 || (row as AdminForumReplyItem).childCount > 0"
              class="flex flex-wrap items-center gap-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              <span v-if="(row as AdminForumReplyItem).reactionCount > 0" class="inline-flex items-center gap-1 tabular-nums">
                <UIcon name="i-lucide-thumbs-up" class="size-3" />
                {{ t(`${NS}.reactions`, { count: (row as AdminForumReplyItem).reactionCount }) }}
              </span>
              <span v-if="(row as AdminForumReplyItem).childCount > 0" class="inline-flex items-center gap-1 tabular-nums">
                <UIcon name="i-lucide-message-circle" class="size-3" />
                {{ t(`${NS}.childReplies`, { count: (row as AdminForumReplyItem).childCount }) }}
              </span>
            </div>
          </div>
        </template>

        <template #cell-author="{ row }">
          <div class="reply-entity-cell flex min-w-0 items-center justify-between gap-1.5 py-1">
            <NuxtLink
              :to="`/admin/users/${(row as AdminForumReplyItem).authorId}`"
              class="group/author inline-flex min-w-0 max-w-full items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
            >
              <AdminUserAvatar
                :src="(row as AdminForumReplyItem).authorAvatarUrl"
                :name="(row as AdminForumReplyItem).authorName"
                size="sm"
              />
              <div class="min-w-0">
                <span class="block truncate text-sm font-medium leading-tight">
                  {{ (row as AdminForumReplyItem).authorName }}
                </span>
                <span class="block font-mono text-[11px] leading-tight text-[var(--md-sys-color-on-surface-variant)]">
                  UID {{ (row as AdminForumReplyItem).authorId }}
                </span>
              </div>
            </NuxtLink>
            <md-icon-button
              v-if="userId !== (row as AdminForumReplyItem).authorId"
              class="reply-quick-filter shrink-0"
              :data-testid="`admin-forum-replies-only-user-${(row as AdminForumReplyItem).id}`"
              :aria-label="t(`${NS}.onlyThisUser`)"
              :title="t(`${NS}.onlyThisUser`)"
              @click="filterBy('userId', (row as AdminForumReplyItem).authorId, (row as AdminForumReplyItem).authorName)"
            >
              <UIcon name="i-lucide-filter" class="size-4" />
            </md-icon-button>
          </div>
        </template>

        <template #cell-topic="{ row }">
          <div class="reply-entity-cell flex min-w-0 items-center justify-between gap-1.5 py-1">
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <span class="inline-flex shrink-0 items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ (row as AdminForumReplyItem).boardName }}
              </span>
              <NuxtLink
                :to="topicLink(row as AdminForumReplyItem)"
                target="_blank"
                class="group/topic inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
              >
                <span class="line-clamp-2 min-w-0">{{ (row as AdminForumReplyItem).topicTitle }}</span>
                <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-all group-hover/topic:translate-x-0.5 group-hover/topic:-translate-y-0.5 group-hover/topic:text-[var(--md-sys-color-primary)]" />
              </NuxtLink>
            </div>
            <md-icon-button
              v-if="topicId !== (row as AdminForumReplyItem).topicId"
              class="reply-quick-filter shrink-0"
              :data-testid="`admin-forum-replies-only-topic-${(row as AdminForumReplyItem).id}`"
              :aria-label="t(`${NS}.onlyThisTopic`)"
              :title="t(`${NS}.onlyThisTopic`)"
              @click="filterBy('topicId', (row as AdminForumReplyItem).topicId, (row as AdminForumReplyItem).topicTitle)"
            >
              <UIcon name="i-lucide-filter" class="size-4" />
            </md-icon-button>
          </div>
        </template>

        <template #cell-createdAt="{ row }">
          <time
            :datetime="(row as AdminForumReplyItem).createdAt"
            class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ formatTime((row as AdminForumReplyItem).createdAt) }}
          </time>
        </template>

        <template #cell-deletion="{ row }">
          <div class="min-w-0 space-y-1 py-1 text-xs">
            <p
              v-if="(row as AdminForumReplyItem).deletedBy || (row as AdminForumReplyItem).deletedAt"
              class="m-0 font-medium text-[var(--md-sys-color-on-surface)]"
            >
              {{ t(`${NS}.deletedBy`, {
                name: (row as AdminForumReplyItem).deletedByName ?? t(`${NS}.unknownModerator`),
                time: formatTime((row as AdminForumReplyItem).deletedAt)
              }) }}
            </p>
            <p v-else class="m-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${NS}.legacyDeleted`) }}
            </p>
            <p
              v-if="(row as AdminForumReplyItem).deleteReason"
              class="m-0 line-clamp-2 break-words text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ (row as AdminForumReplyItem).deleteReason }}
            </p>
          </div>
        </template>

        <template #cell-actions="{ row }">
          <div class="inline-flex items-center justify-end gap-1">
            <md-text-button
              type="button"
              :data-testid="`admin-forum-replies-highlight-${(row as AdminForumReplyItem).id}`"
              :disabled="busyId !== null || undefined"
              @click="toggleHighlight(row as AdminForumReplyItem)"
            >
              <UIcon slot="icon" :name="(row as AdminForumReplyItem).highlighted ? 'i-lucide-sparkles' : 'i-lucide-sparkle'" class="size-4" />
              {{ t((row as AdminForumReplyItem).highlighted ? `${NS}.unhighlight` : `${NS}.highlight`) }}
            </md-text-button>

            <span :title="(row as AdminForumReplyItem).accepted ? t(`${NS}.acceptedProtectedHint`) : undefined">
              <md-text-button
                type="button"
                class="reply-danger-action"
                :data-testid="`admin-forum-replies-delete-${(row as AdminForumReplyItem).id}`"
                :disabled="busyId !== null || (row as AdminForumReplyItem).accepted || undefined"
                @click="deleting = row as AdminForumReplyItem"
              >
                <UIcon slot="icon" name="i-lucide-trash-2" class="size-4" />
                {{ t(`${NS}.delete`) }}
              </md-text-button>
            </span>
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="totalPages > 1"
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="load($event)"
      />
    </div>

    <ModalDialog
      :open="deleting !== null"
      data-testid="forum-reply-delete-dialog"
      icon="i-lucide-trash-2"
      :title="t(`${NS}.deleteDialog.title`)"
      max-width="32rem"
      @close="deleting = null"
    >
      <div v-if="shownDeleting" class="ui-dialog-form">
        <blockquote class="m-0 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
          <p class="m-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ shownDeleting.authorName }}
          </p>
          <p class="m-0 mt-1 line-clamp-4 whitespace-pre-line break-words text-sm leading-6">
            <SmileyText v-if="shownDeleting.content" :text="shownDeleting.content" />
            <span v-else class="italic text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${NS}.imageOnly`, { count: shownDeleting.imageUrls.length }) }}
            </span>
          </p>
        </blockquote>

        <p
          v-if="shownDeleting.childCount > 0"
          data-testid="forum-reply-delete-children-warning"
          class="m-0 flex items-start gap-2 text-sm text-[var(--md-sys-color-error)]"
        >
          <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0" />
          {{ t(`${NS}.deleteDialog.withChildren`, { count: shownDeleting.childCount }) }}
        </p>

        <md-chip-set :aria-label="t(`${NS}.deleteDialog.presetsLabel`)">
          <md-assist-chip
            v-for="preset in DELETE_REASON_PRESETS"
            :key="preset"
            :data-preset="preset"
            :label="t(`${NS}.deleteDialog.presets.${preset}`)"
            @click="fillDeletePreset(preset)"
          />
        </md-chip-set>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${NS}.deleteDialog.reason`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="deleteReason"
              data-testid="forum-reply-delete-reason"
              rows="3"
              required
              :maxlength="DELETE_REASON_MAX"
              :placeholder="t(`${NS}.deleteDialog.reason`)"
              class="ui-dialog-field__input"
              :aria-label="t(`${NS}.deleteDialog.reason`)"
            />
          </label>
          <p class="ui-dialog-field__hint m-0">{{ t(`${NS}.deleteDialog.reasonHint`) }}</p>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="forum-reply-delete-confirm"
          class="ui-dialog-btn ui-dialog-btn--danger"
          :disabled="busyId !== null || !deleteReason.trim()"
          @click="confirmDelete"
        >
          {{ t(`${NS}.deleteDialog.confirm`) }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.reply-thread__context {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  padding-left: 20px;
}

.reply-thread__spine {
  position: absolute;
  left: 5px;
  top: 50%;
  width: 11px;
  height: 10px;
  border-top: 1.5px solid var(--md-sys-color-outline-variant);
  border-left: 1.5px solid var(--md-sys-color-outline-variant);
  border-top-left-radius: 6px;
  pointer-events: none;
}

.reply-thread__quote {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 1.4;
}

.reply-quick-filter {
  opacity: 0;
  transition: opacity 150ms ease;
}

tr:hover .reply-quick-filter,
.reply-entity-cell:focus-within .reply-quick-filter {
  opacity: 1;
}

@media (hover: none) {
  .reply-quick-filter {
    opacity: 0.75;
  }
}

.reply-danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
  --md-text-button-hover-icon-color: var(--md-sys-color-error);
  --md-text-button-focus-icon-color: var(--md-sys-color-error);
  --md-text-button-pressed-icon-color: var(--md-sys-color-error);
}
</style>
