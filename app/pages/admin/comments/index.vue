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
import SmileyText from '../../../components/common/SmileyText.vue'
import AdminListToolbar from '../../../components/admin/AdminListToolbar.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import AdminUserAvatar from '../../../components/admin/AdminUserAvatar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import CommentDeleteDialog from '../../../components/admin/comments/CommentDeleteDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { ApiError } from '../../../services/http'
import { approveModerationComment, deleteModerationComment, fetchModerationComments } from '../../../features/content/api/comment-moderation'
import type { CommentModerationStatus, ModerationComment } from '../../../features/content/model/comment-moderation'
import { resolveArticleDetailRoute } from '../../../features/content/presentation/article-detail-route'
import { isValidId, routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const PAGE = 'admin.comments'
const PAGE_SIZE = 20
const STATUSES: CommentModerationStatus[] = ['visible', 'pending', 'deleted']

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function queryId(key: 'articleId' | 'userId'): string {
  const value = routeParamId(route.query[key] as string | string[] | undefined)
  return isValidId(value) ? value : ''
}

function parseInitialStatus(raw: string): CommentModerationStatus {
  if (raw === 'pending' || raw === 'deleted') return raw
  return 'visible'
}

const status = ref<CommentModerationStatus>(parseInitialStatus(routeParamId(route.query.status as string | undefined)))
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

const ARTICLE_TYPE_ICONS: Record<string, string> = {
  VIDEO: 'i-lucide-clapperboard',
  GAME: 'i-lucide-gamepad-2',
  LITERATURE: 'i-lucide-book-open',
  MUSIC: 'i-lucide-music-2',
  GALLERY: 'i-lucide-images'
}

const tabs = computed(() => STATUSES.map(key => ({ key, label: t(`${PAGE}.tabs.${key}`) })))
const columns = computed<AdminTableColumn[]>(() => [
  { key: 'comment', label: t(`${PAGE}.columns.comment`) },
  { key: 'author', label: t(`${PAGE}.columns.author`), width: '13.5rem' },
  { key: 'article', label: t(`${PAGE}.columns.article`), width: '28%' },
  { key: 'createdAt', label: t(`${PAGE}.columns.createdAt`), width: '9.5rem' },
  status.value === 'deleted'
    ? { key: 'deletion', label: t(`${PAGE}.columns.deletion`), width: '15rem' }
    : { key: 'actions', label: t(`${PAGE}.columns.actions`), width: status.value === 'pending' ? '12.5rem' : '7.5rem', align: 'right' }
])

function articleTypeIcon(type: string): string {
  return ARTICLE_TYPE_ICONS[type] ?? 'i-lucide-file-text'
}

function hasCommentMeta(row: ModerationComment): boolean {
  return row.likeCount > 0 || (!row.parentId && row.replyCount > 0)
}

function parentCommentLink(row: ModerationComment): string | null {
  if (!row.parentId || row.replyContext?.parentDeleted) return null
  const path = resolveArticleDetailRoute(row.articleType, row.articleId)
  if (!path) return null
  return `${path}?comment=${encodeURIComponent(row.parentId)}#comment-${row.parentId}`
}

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
      status: status.value === 'visible' ? undefined : status.value,
      keyword: keyword.value || undefined,
      articleId: articleId.value || undefined,
      userId: userId.value || undefined
    }
  })
  void load(1)
}

function switchStatus(next: string) {
  status.value = parseInitialStatus(next)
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

async function approveComment(row: ModerationComment) {
  if (busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await approveModerationComment(row.id, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.approved`))
    void navBadges.refresh()
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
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
    void navBadges.refresh()
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

/** 还在的评论定位到它本身；待审核或删掉的只能回到作品页 */
function commentLink(row: ModerationComment) {
  const path = resolveArticleDetailRoute(row.articleType, row.articleId)
  if (!path) return null
  return row.status === 'VISIBLE' ? `${path}?comment=${encodeURIComponent(row.id)}#comment-${row.id}` : path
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

    <div
      v-if="articleId || userId"
      class="flex flex-wrap items-center gap-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
        <UIcon name="i-lucide-filter" class="size-3.5" />
        {{ t(`${PAGE}.filters.label`) }}
      </span>
      <md-chip-set data-testid="admin-comments-filters" :aria-label="t(`${PAGE}.filters.label`)">
        <md-input-chip
          v-if="articleId" data-testid="admin-comments-filter-article" :label="articleFilterLabel" remove-only
          :aria-label-remove="t(`${PAGE}.filters.remove`)" @remove.prevent="filterBy('articleId', '')"
        />
        <md-input-chip
          v-if="userId" data-testid="admin-comments-filter-user" :label="userFilterLabel" remove-only
          :aria-label-remove="t(`${PAGE}.filters.remove`)" @remove.prevent="filterBy('userId', '')"
        />
      </md-chip-set>
    </div>

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending && !rows.length"
      :refreshing="pending && rows.length > 0"
      :empty-text="t(`${PAGE}.empty.${status}`)"
      data-testid="admin-comments-table"
    >
      <template #cell-comment="{ row }">
        <div class="min-w-0 py-2" :data-comment-id="(row as ModerationComment).id">
          <!-- 二级回复：以轻量弧形引线串联上方原评摘要与下方主回复正文 -->
          <div v-if="(row as ModerationComment).parentId" class="comment-reply-thread">
            <div class="comment-reply-thread__context">
              <span class="comment-reply-thread__spine" aria-hidden="true" />
              <component
                :is="parentCommentLink(row as ModerationComment) ? 'a' : 'span'"
                :href="parentCommentLink(row as ModerationComment) ?? undefined"
                :target="parentCommentLink(row as ModerationComment) ? '_blank' : undefined"
                rel="noopener noreferrer"
                data-testid="comment-parent-quote"
                class="comment-reply-thread__quote"
                :class="parentCommentLink(row as ModerationComment) ? 'comment-reply-thread__quote--link' : ''"
              >
                <template v-if="(row as ModerationComment).replyContext?.parentAuthorName || (row as ModerationComment).replyContext?.parentExcerpt || (row as ModerationComment).replyContext?.parentDeleted">
                  <span
                    v-if="(row as ModerationComment).replyContext?.parentAuthorName"
                    class="shrink-0 font-medium text-[var(--md-sys-color-on-surface-variant)]"
                  >@{{ (row as ModerationComment).replyContext!.parentAuthorName }}</span>
                  <span v-if="(row as ModerationComment).replyContext?.parentExcerpt" class="min-w-0 truncate text-[var(--md-sys-color-outline)]">
                    <SmileyText :text="(row as ModerationComment).replyContext!.parentExcerpt" />
                  </span>
                  <span v-else-if="(row as ModerationComment).replyContext?.parentDeleted" class="italic text-[var(--md-sys-color-outline)]">
                    {{ t(`${PAGE}.parentDeleted`) }}
                  </span>
                  <AdminStatusBadge
                    v-if="(row as ModerationComment).replyContext?.parentDeleted && (row as ModerationComment).replyContext?.parentExcerpt"
                    size="sm"
                    tone="danger"
                    :label="t(`${PAGE}.tabs.deleted`)"
                  />
                </template>
                <span v-else class="truncate text-[var(--md-sys-color-outline)]">
                  {{ t(`${PAGE}.parentFallback`, { id: (row as ModerationComment).parentId }) }}
                </span>
              </component>
            </div>

            <div data-testid="comment-reply-body" class="space-y-1">
              <p class="m-0 line-clamp-3 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
                <span
                  v-if="(row as ModerationComment).replyContext?.replyToAuthorName"
                  class="mr-1.5 font-medium text-[var(--md-sys-color-primary)]"
                >{{ t(`${PAGE}.replyToUser`, { name: `@${(row as ModerationComment).replyContext!.replyToAuthorName}` }) }}：</span>
                <SmileyText :text="(row as ModerationComment).content" />
              </p>
              <div v-if="(row as ModerationComment).likeCount > 0" class="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span class="inline-flex items-center gap-1 tabular-nums">
                  <UIcon name="i-lucide-thumbs-up" class="size-3" />
                  {{ t(`${PAGE}.likes`, { count: (row as ModerationComment).likeCount }) }}
                </span>
              </div>
            </div>
          </div>

          <!-- 根评论：平铺展示正文与楼层回复统计 -->
          <div v-else class="space-y-1.5">
            <p class="m-0 line-clamp-3 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
              <SmileyText :text="(row as ModerationComment).content" />
            </p>
            <div v-if="hasCommentMeta(row as ModerationComment)" class="flex flex-wrap items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span v-if="(row as ModerationComment).likeCount > 0" class="inline-flex items-center gap-1 tabular-nums">
                <UIcon name="i-lucide-thumbs-up" class="size-3" />
                {{ t(`${PAGE}.likes`, { count: (row as ModerationComment).likeCount }) }}
              </span>
              <span v-if="(row as ModerationComment).replyCount > 0" class="inline-flex items-center gap-1 tabular-nums">
                <UIcon name="i-lucide-message-circle" class="size-3" />
                {{ t(`${PAGE}.replies`, { count: (row as ModerationComment).replyCount }) }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <template #cell-author="{ row }">
        <div class="flex min-w-0 items-center justify-between gap-1.5">
          <div v-if="(row as ModerationComment).legacyGuest" class="flex min-w-0 flex-1 items-center gap-2 py-1">
            <AdminUserAvatar :src="(row as ModerationComment).authorAvatarUrl" :name="(row as ModerationComment).authorName" size="sm" muted />
            <div class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                {{ (row as ModerationComment).authorName }}
              </span>
              <span class="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`${PAGE}.legacyGuest`) }}
              </span>
            </div>
          </div>
          <NuxtLink
            v-else
            :to="`/admin/users/${(row as ModerationComment).authorId}`"
            class="group/author inline-flex min-w-0 max-w-full items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
          >
            <AdminUserAvatar :src="(row as ModerationComment).authorAvatarUrl" :name="(row as ModerationComment).authorName" size="sm" />
            <span class="truncate">{{ (row as ModerationComment).authorName }}</span>
          </NuxtLink>
          <md-icon-button
            v-if="!(row as ModerationComment).legacyGuest && userId !== (row as ModerationComment).authorId"
            class="comment-filter shrink-0"
            :data-testid="`admin-comments-only-user-${(row as ModerationComment).id}`"
            :aria-label="t(`${PAGE}.onlyThisUser`)" :title="t(`${PAGE}.onlyThisUser`)"
            @click="filterBy('userId', (row as ModerationComment).authorId)"
          >
            <UIcon name="i-lucide-filter" />
          </md-icon-button>
        </div>
      </template>

      <template #cell-article="{ row }">
        <div class="flex min-w-0 items-center justify-between gap-1.5 py-1">
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <span class="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon :name="articleTypeIcon((row as ModerationComment).articleType)" class="size-3 shrink-0" />
              {{ t(`creator.types.${(row as ModerationComment).articleType}.label`) }}
            </span>
            <NuxtLink
              v-if="commentLink(row as ModerationComment)"
              :to="commentLink(row as ModerationComment)!"
              target="_blank"
              class="group/work inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-primary)]"
            >
              <span class="line-clamp-2 min-w-0">{{ (row as ModerationComment).articleTitle || t(`${PAGE}.untitled`) }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)] transition-all group-hover/work:translate-x-0.5 group-hover/work:-translate-y-0.5 group-hover/work:text-[var(--md-sys-color-primary)]" />
            </NuxtLink>
            <span v-else class="line-clamp-2 min-w-0 text-sm text-[var(--md-sys-color-on-surface)]">
              {{ (row as ModerationComment).articleTitle || t(`${PAGE}.untitled`) }}
            </span>
          </div>
          <md-icon-button
            v-if="articleId !== (row as ModerationComment).articleId" class="comment-filter shrink-0"
            :data-testid="`admin-comments-only-article-${(row as ModerationComment).id}`"
            :aria-label="t(`${PAGE}.onlyThisArticle`)" :title="t(`${PAGE}.onlyThisArticle`)"
            @click="filterBy('articleId', (row as ModerationComment).articleId)"
          >
            <UIcon name="i-lucide-filter" />
          </md-icon-button>
        </div>
      </template>

      <template #cell-createdAt="{ row }">
        <time
          :datetime="(row as ModerationComment).createdAt"
          class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ formatTime((row as ModerationComment).createdAt) }}
        </time>
      </template>

      <template #cell-deletion="{ row }">
        <div class="min-w-0 space-y-1 py-1 text-xs">
          <p v-if="(row as ModerationComment).deletedBy || (row as ModerationComment).deletedAt" class="m-0 font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`${PAGE}.deletedBy`, { name: (row as ModerationComment).deletedByName ?? t(`${PAGE}.unknownModerator`), time: formatTime((row as ModerationComment).deletedAt) }) }}
          </p>
          <p v-else class="m-0 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.legacyDeleted`) }}
          </p>
          <p v-if="(row as ModerationComment).deleteReason" class="m-0 line-clamp-2 break-words text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as ModerationComment).deleteReason }}
          </p>
        </div>
      </template>

      <template #cell-actions="{ row }">
        <div class="inline-flex items-center justify-end gap-1.5">
          <md-filled-tonal-button
            v-if="(row as ModerationComment).status === 'PENDING'"
            :data-testid="`admin-comments-approve-${(row as ModerationComment).id}`"
            :disabled="busy || undefined"
            @click="approveComment(row as ModerationComment)"
          >
            <UIcon slot="icon" name="i-lucide-check" />
            {{ t(`${PAGE}.approve`) }}
          </md-filled-tonal-button>
          <md-text-button
            class="danger-action" :data-testid="`admin-comments-delete-${(row as ModerationComment).id}`"
            :disabled="busy || undefined" @click="deleting = row as ModerationComment"
          >
            <UIcon slot="icon" name="i-lucide-trash-2" />
            {{ t(`${PAGE}.delete`) }}
          </md-text-button>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      v-if="totalPages > 1" :current="page" :total-pages="totalPages" :total-elements="totalElements"
      :disabled="pending" @change="load($event)"
    />

    <CommentDeleteDialog :comment="deleting" :busy="busy" @confirm="confirmDelete" @close="deleting = null" />
  </section>
</template>

<style scoped>
.comment-reply-thread__context {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  padding-left: 22px;
  margin-bottom: 2px;
}

.comment-reply-thread__spine {
  position: absolute;
  left: 5px;
  top: 50%;
  width: 12px;
  height: 11px;
  border-top: 1.5px solid var(--md-sys-color-outline-variant);
  border-left: 1.5px solid var(--md-sys-color-outline-variant);
  border-top-left-radius: 6px;
  pointer-events: none;
}

.comment-reply-thread__quote {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  border-radius: 6px;
  padding: 1px 6px;
  margin-left: -4px;
  font-size: 12px;
  line-height: 18px;
  text-decoration: none;
  transition: background-color 150ms cubic-bezier(0.2, 0, 0, 1);
}

.comment-reply-thread__quote--link:hover {
  background: var(--md-sys-color-surface-container-high);
}

.comment-filter {
  --md-icon-button-icon-size: 15px;
  --md-icon-button-state-layer-height: 28px;
  --md-icon-button-state-layer-width: 28px;
  width: 28px;
  height: 28px;
}

@media (hover: hover) {
  .comment-filter {
    opacity: 0;
    transition: opacity 150ms cubic-bezier(0.2, 0, 0, 1);
  }
  :deep(.ui-table__row:hover) .comment-filter,
  .comment-filter:focus-visible,
  .comment-filter:focus-within {
    opacity: 1;
  }
}

.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
}
</style>
