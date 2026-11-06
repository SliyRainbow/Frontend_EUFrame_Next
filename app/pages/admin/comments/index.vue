<script setup lang="ts">
/**
 * 评论管理：全站作品下的评论，最新的在前。编辑与管理员可用。
 *
 * 只看某位用户或某部作品的评论时，条件写在地址栏里（userId / articleId）并显示成可移除的条件，
 * 刷新、转发链接都还在；用户详情页的「查看 TA 的评论」就是这样进来的。
 * 删除附原因，作者会在通知里看到；删掉的留在「已删除」里，谁删的、为什么删都查得到。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import CommentDeleteDialog from '../../../components/admin/comments/CommentDeleteDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { deleteModerationComment, fetchModerationComments } from '../../../features/content/api/comment-moderation'
import type { CommentModerationStatus, ModerationComment } from '../../../features/content/model/comment-moderation'
import { resolveArticleDetailRoute } from '../../../features/content/presentation/article-detail-route'
import { isValidId, routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const PAGE = 'admin.comments'
const PAGE_SIZE = 20
const STATUSES: CommentModerationStatus[] = ['visible', 'deleted']

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function queryId(key: 'articleId' | 'userId'): string {
  const value = routeParamId(route.query[key] as string | string[] | undefined)
  return isValidId(value) ? value : ''
}

const status = ref<CommentModerationStatus>(routeParamId(route.query.status as string | undefined) === 'deleted' ? 'deleted' : 'visible')
const keywordInput = ref(routeParamId(route.query.keyword as string | undefined))
const keyword = ref(keywordInput.value)
const articleId = ref(queryId('articleId'))
const userId = ref(queryId('userId'))

const rows = ref<ModerationComment[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const deleting = ref<ModerationComment | null>(null)
const busy = ref(false)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, keyword.value, articleId.value, userId.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; page.value = 1; totalPages.value = 0; totalElements.value = 0
  pending.value = false; busy.value = false; deleting.value = null; keyword.value = ''; keywordInput.value = ''
}, { flush: 'sync' })

const tabs = computed(() => STATUSES.map(key => ({ key, label: t(`${PAGE}.tabs.${key}`) })))
const columns = computed<AdminTableColumn[]>(() => [
  { key: 'comment', label: t(`${PAGE}.columns.comment`) },
  { key: 'article', label: t(`${PAGE}.columns.article`), width: '15rem' },
  status.value === 'deleted'
    ? { key: 'deletion', label: t(`${PAGE}.columns.deletion`), width: '15rem' }
    : { key: 'actions', label: t(`${PAGE}.columns.actions`), width: '9rem', align: 'right' }
])

/** 条件上显示名字：从列表里认出来；列表为空时只有编号 */
const articleFilterLabel = computed(() => {
  const title = rows.value.find(row => row.articleId === articleId.value)?.articleTitle
  return t(`${PAGE}.filters.article`, { name: title || `#${articleId.value}` })
})
const userFilterLabel = computed(() => {
  const name = rows.value.find(row => row.authorId === userId.value)?.authorName
  return t(`${PAGE}.filters.user`, { name: name || `#${userId.value}` })
})

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function fetchPage(pageNumber: number, signal: AbortSignal) {
  return fetchModerationComments({
    status: status.value,
    keyword: keyword.value,
    articleId: articleId.value,
    userId: userId.value,
    page: pageNumber,
    size: PAGE_SIZE
  }, { signal })
}

async function load(nextPage = page.value) {
  const request = reads.begin(true)
  pending.value = true
  try {
    let result = await fetchPage(nextPage, request.signal)
    if (!request.current()) return
    // 删掉最后一页的最后一条后这一页空了：退回新的最后一页，而不是停在一张空表上
    if (result.content.length === 0 && result.totalPages > 0 && nextPage > result.totalPages) {
      result = await fetchPage(result.totalPages, request.signal)
    }
    if (!request.current()) return
    rows.value = result.content
    page.value = result.number + 1
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

/** 条件变了：同步到地址栏，从第一页重新看 */
function applyFilters() {
  void router.replace({
    query: {
      ...route.query,
      status: status.value === 'deleted' ? 'deleted' : undefined,
      keyword: keyword.value || undefined,
      articleId: articleId.value || undefined,
      userId: userId.value || undefined
    }
  })
  void load(1)
}

function switchStatus(next: string) {
  status.value = next === 'deleted' ? 'deleted' : 'visible'
  applyFilters()
}

function search(value: string) {
  keyword.value = value.trim()
  applyFilters()
}

function filterBy(key: 'articleId' | 'userId', value: string) {
  if (key === 'articleId') articleId.value = value
  else userId.value = value
  applyFilters()
}

async function confirmDelete(reason: string) {
  const target = deleting.value
  if (!target || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const deletion = await deleteModerationComment(target.id, reason, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.deleted`, { count: deletion.deletedCount }))
    if (deleting.value === target) deleting.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

/** 还在的评论定位到它本身；删掉的只能回到作品页 */
function commentLink(row: ModerationComment) {
  const path = resolveArticleDetailRoute(row.articleType, row.articleId)
  if (!path) return null
  return row.status === 'DELETED' ? path : `${path}?comment=${encodeURIComponent(row.id)}#comment-${row.id}`
}

function formatTime(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

onMounted(() => { void load(1) })
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-comments-page" class="space-y-4">
    <PageHeader icon="i-lucide-message-square-text" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

    <AdminListToolbar
      test-id="admin-comments-toolbar"
      :tabs="tabs"
      :active-key="status"
      :tabs-label="t(`${PAGE}.tabsLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      searchable
      :search-value="keywordInput"
      :search-placeholder="t(`${PAGE}.searchPlaceholder`)"
      @update:active-key="switchStatus"
      @update:search-value="keywordInput = $event"
      @search="search"
      @refresh="load()"
    />

    <md-chip-set v-if="articleId || userId" data-testid="admin-comments-filters" :aria-label="t(`${PAGE}.filters.label`)">
      <md-input-chip
        v-if="articleId" data-testid="admin-comments-filter-article" :label="articleFilterLabel" remove-only
        :aria-label-remove="t(`${PAGE}.filters.remove`)" @remove.prevent="filterBy('articleId', '')"
      />
      <md-input-chip
        v-if="userId" data-testid="admin-comments-filter-user" :label="userFilterLabel" remove-only
        :aria-label-remove="t(`${PAGE}.filters.remove`)" @remove.prevent="filterBy('userId', '')"
      />
    </md-chip-set>

    <DataTable :columns="columns" :rows="rows" :loading="pending" :empty-text="t(`${PAGE}.empty.${status}`)" data-testid="admin-comments-table">
      <template #cell-comment="{ row }">
        <div class="min-w-0 space-y-1 py-1" :data-comment-id="(row as ModerationComment).id">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span v-if="(row as ModerationComment).legacyGuest" class="font-medium">{{ (row as ModerationComment).authorName }}</span>
            <NuxtLink
              v-else :to="`/admin/users/${(row as ModerationComment).authorId}`"
              class="font-medium text-[var(--md-sys-color-primary)] hover:underline"
            >
              {{ (row as ModerationComment).authorName }}
            </NuxtLink>
            <span v-if="(row as ModerationComment).legacyGuest" class="comment-tag">{{ t(`${PAGE}.legacyGuest`) }}</span>
            <md-icon-button
              v-else-if="userId !== (row as ModerationComment).authorId" class="comment-filter"
              :data-testid="`admin-comments-only-user-${(row as ModerationComment).id}`"
              :aria-label="t(`${PAGE}.onlyThisUser`)" :title="t(`${PAGE}.onlyThisUser`)"
              @click="filterBy('userId', (row as ModerationComment).authorId)"
            >
              <UIcon name="i-lucide-filter" />
            </md-icon-button>
            <span v-if="(row as ModerationComment).parentId" class="comment-tag">{{ t(`${PAGE}.reply`) }}</span>
          </div>
          <p class="m-0 line-clamp-4 whitespace-pre-line break-words">{{ (row as ModerationComment).content }}</p>
          <p class="m-0 flex flex-wrap gap-x-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <time :datetime="(row as ModerationComment).createdAt">{{ formatTime((row as ModerationComment).createdAt) }}</time>
            <span>{{ t(`${PAGE}.likes`, { count: (row as ModerationComment).likeCount }) }}</span>
            <span v-if="!(row as ModerationComment).parentId && (row as ModerationComment).replyCount > 0">
              {{ t(`${PAGE}.replies`, { count: (row as ModerationComment).replyCount }) }}
            </span>
          </p>
        </div>
      </template>

      <template #cell-article="{ row }">
        <div class="min-w-0 space-y-1">
          <div class="flex items-center gap-1">
            <NuxtLink
              v-if="commentLink(row as ModerationComment)" :to="commentLink(row as ModerationComment)!" target="_blank"
              class="line-clamp-2 min-w-0 text-[var(--md-sys-color-primary)] hover:underline"
            >
              {{ (row as ModerationComment).articleTitle || t(`${PAGE}.untitled`) }}
            </NuxtLink>
            <span v-else class="line-clamp-2 min-w-0">{{ (row as ModerationComment).articleTitle || t(`${PAGE}.untitled`) }}</span>
            <md-icon-button
              v-if="articleId !== (row as ModerationComment).articleId" class="comment-filter shrink-0"
              :data-testid="`admin-comments-only-article-${(row as ModerationComment).id}`"
              :aria-label="t(`${PAGE}.onlyThisArticle`)" :title="t(`${PAGE}.onlyThisArticle`)"
              @click="filterBy('articleId', (row as ModerationComment).articleId)"
            >
              <UIcon name="i-lucide-filter" />
            </md-icon-button>
          </div>
          <p class="m-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.types.${(row as ModerationComment).articleType}.label`) }}</p>
        </div>
      </template>

      <template #cell-deletion="{ row }">
        <div class="min-w-0 space-y-1 text-xs">
          <p class="m-0">
            {{ t(`${PAGE}.deletedBy`, { name: (row as ModerationComment).deletedByName ?? t(`${PAGE}.unknownModerator`), time: formatTime((row as ModerationComment).deletedAt) }) }}
          </p>
          <p v-if="(row as ModerationComment).deleteReason" class="m-0 line-clamp-3 break-words text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as ModerationComment).deleteReason }}
          </p>
        </div>
      </template>

      <template #cell-actions="{ row }">
        <md-text-button
          class="danger-action" :data-testid="`admin-comments-delete-${(row as ModerationComment).id}`"
          :disabled="busy || undefined" @click="deleting = row as ModerationComment"
        >
          <UIcon slot="icon" name="i-lucide-trash-2" />
          {{ t(`${PAGE}.delete`) }}
        </md-text-button>
      </template>
    </DataTable>

    <Pagination
      v-if="totalPages > 1" :model-value="page" :total-pages="totalPages" :total-elements="totalElements"
      :disabled="pending" @update:model-value="load($event)"
    />

    <CommentDeleteDialog :comment="deleting" :busy="busy" @confirm="confirmDelete" @close="deleting = null" />
  </section>
</template>

<style scoped>
.comment-tag {
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container-high);
  padding: 0.125rem 0.5rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
}
.comment-filter {
  --md-icon-button-icon-size: 16px;
  --md-icon-button-state-layer-height: 28px;
  --md-icon-button-state-layer-width: 28px;
  width: 28px;
  height: 28px;
}
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
}
</style>
