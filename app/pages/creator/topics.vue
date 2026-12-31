<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 创作者中心·我的帖子：全部状态（草稿/待审/已发布/被驳回/已隐藏）的列表与管理。
 * 编辑统一跳创作者发帖编辑器（?topic=id 进入编辑模式）；草稿可直接发布；删除为软删。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRuntimeConfig } from '#imports'
import CreatorMobileTabs from '../../components/creator/CreatorMobileTabs.vue'
import CreatorWorkCover from '../../components/creator/CreatorWorkCover.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useSeo } from '../../composables/ui/useSeo'
import {
  deleteForumTopic,
  fetchMyForumTopics,
  publishForumTopic,
  type ForumTopicStatus,
  type ForumTopicSummary
} from '../../features/forum/api/forum'
import { formatMessageTime } from '../../utils/messageTime'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t, n } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const feedback = useFeedback()
const { sessionKey, isAuthenticated } = useAuthSession()

useSeo({ title: () => t('forum.manage.title'), robots: 'noindex,nofollow' })

const STATUS_TABS: Array<ForumTopicStatus | ''> = ['', 'PUBLISHED', 'PENDING', 'DRAFT', 'REJECTED']

const activeStatus = ref<ForumTopicStatus | ''>('')
const accountIdentity = computed(() => JSON.stringify([sessionKey.value, isAuthenticated.value]))
const listIdentity = computed(() => JSON.stringify([accountIdentity.value, activeStatus.value]))
const listScope = useRequestScope(listIdentity)
const mutationScope = useRequestScope(accountIdentity)
const items = ref<ForumTopicSummary[]>([])
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)
const pending = ref(false)
const loadingMore = ref(false)
const error = ref(false)
const moreError = ref(false)
/** 单条操作（发布/删除）请求中的帖子 id */
const busyIds = ref<string[]>([])
const confirmDeleteId = ref<string | null>(null)
const confirmBusy = ref(false)

async function load() {
  const request = listScope.begin(true)
  items.value = []
  nextCursor.value = null
  hasMore.value = false
  loadingMore.value = false
  moreError.value = false
  pending.value = false
  error.value = false
  if (!isAuthenticated.value) { request.finish(); return }
  pending.value = true
  try {
    const page = await fetchMyForumTopics(
      { status: activeStatus.value || undefined },
      { apiBase, signal: request.signal }
    )
    if (!request.current()) return
    items.value = page.items
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch {
    if (request.current()) error.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

async function loadMore() {
  if (!isAuthenticated.value || pending.value || !hasMore.value || !nextCursor.value || loadingMore.value) return
  const request = listScope.begin()
  loadingMore.value = true
  moreError.value = false
  try {
    const page = await fetchMyForumTopics(
      { status: activeStatus.value || undefined, cursor: nextCursor.value },
      { apiBase, signal: request.signal }
    )
    if (!request.current()) return
    const existing = new Set(items.value.map(item => item.id))
    items.value = [...items.value, ...page.items.filter(item => !existing.has(item.id))]
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch {
    if (request.current()) moreError.value = true
  } finally {
    if (request.current()) loadingMore.value = false
    request.finish()
  }
}

function switchStatus(status: ForumTopicStatus | '') {
  if (activeStatus.value === status) return
  activeStatus.value = status
}

function statusClass(status: ForumTopicStatus): string {
  if (status === 'PUBLISHED') return 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
  if (status === 'REJECTED') return 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
  if (status === 'PENDING') return 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
  return 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
}

function topicSecondaryLine(topic: ForumTopicSummary): string {
  if (topic.excerpt.trim()) return topic.excerpt
  if (topic.labels.length) return topic.labels.map(label => `#${label.name}`).join(' · ')
  return t('forum.manage.noExcerpt')
}

function openTopic(topic: ForumTopicSummary) {
  if (topic.status === 'PUBLISHED') {
    void navigateTo(`/community/topic/${topic.id}`)
    return
  }
  editTopic(topic)
}

function viewTopic(topic: ForumTopicSummary) {
  if (topic.status === 'PUBLISHED') {
    void navigateTo(`/community/topic/${topic.id}`)
  }
}

function editTopic(topic: ForumTopicSummary) {
  void navigateTo(`/creator/new?type=FORUM&topic=${topic.id}`)
}

async function publishTopic(topic: ForumTopicSummary) {
  if (!isAuthenticated.value || busyIds.value.includes(topic.id)) return
  const request = mutationScope.begin()
  busyIds.value = [...busyIds.value, topic.id]
  try {
    const detail = await publishForumTopic(topic.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success({
      title: detail.status === 'PENDING' ? t('forum.editor.pendingNotice') : t('forum.manage.publishSuccess')
    })
    await load()
  } catch {
    // API failures are displayed by the shared feedback handler.
  } finally {
    if (request.current()) busyIds.value = busyIds.value.filter(id => id !== topic.id)
    request.finish()
  }
}

async function confirmDelete() {
  const id = confirmDeleteId.value
  if (!isAuthenticated.value || !id || confirmBusy.value || busyIds.value.includes(id)) return
  const request = mutationScope.begin()
  confirmBusy.value = true
  busyIds.value = [...busyIds.value, id]
  try {
    await deleteForumTopic(id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success({ title: t('forum.manage.deleteSuccess') })
    confirmDeleteId.value = null
    await load()
  } catch {
    // API failures are displayed by the shared feedback handler.
  } finally {
    if (request.current()) {
      confirmBusy.value = false
      busyIds.value = busyIds.value.filter(item => item !== id)
    }
    request.finish()
  }
}

const empty = computed(() => !pending.value && !error.value && items.value.length === 0)

watch(accountIdentity, () => {
  busyIds.value = []
  confirmDeleteId.value = null
  confirmBusy.value = false
}, { flush: 'sync' })
watch(listIdentity, () => { void load() }, { flush: 'sync' })
onMounted(() => { void load() })
</script>

<template>
  <div data-testid="creator-topics-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4 text-[var(--md-sys-color-on-surface)]">
    <CreatorMobileTabs />

    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)]/60 pb-4">
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
          <UIcon name="i-lucide-messages-square" class="size-5" />
        </span>
        <div class="min-w-0">
          <h1 class="text-xl font-bold leading-7">
            {{ t('forum.manage.title') }}
          </h1>
          <p class="mt-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('forum.manage.description') }}
          </p>
        </div>
      </div>
      <button
        type="button"
        data-testid="creator-topics-compose"
        class="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] transition-opacity hover:opacity-90"
        @click="navigateTo('/creator/new?type=FORUM')"
      >
        <UIcon name="i-lucide-pen-line" class="size-4" />
        {{ t('forum.manage.compose') }}
      </button>
    </header>

    <nav
      data-testid="creator-topics-status-tabs"
      :aria-label="t('forum.manage.statusFilterLabel')"
      class="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-2"
    >
      <button
        v-for="status in STATUS_TABS"
        :key="status || 'all'"
        type="button"
        :data-testid="`creator-topics-tab-${status || 'all'}`"
        :class="[
          'inline-flex h-8 items-center rounded-full px-3.5 text-xs transition-colors',
          activeStatus === status
            ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
            : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'
        ]"
        @click="switchStatus(status)"
      >
        {{ status ? t(`forum.manage.status.${status}`) : t('forum.manage.statusAll') }}
      </button>
    </nav>

    <div v-if="pending" data-testid="creator-topics-loading" class="space-y-2.5">
      <div v-for="index in 6" :key="index" class="ef-shimmer h-20 rounded-2xl" />
    </div>

    <LoadErrorState v-else-if="error" data-testid="creator-topics-error" :pending="pending" :message="t('forum.loadFailed')" @retry="load" />

    <section
      v-else-if="items.length"
      data-testid="creator-topics-list"
      class="divide-y divide-[var(--md-sys-color-outline-variant)]/50 overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)]"
    >
      <article
        v-for="topic in items"
        :key="topic.id"
        data-testid="creator-topic-row"
        class="group flex flex-col gap-3.5 px-4 py-3.5 transition-colors hover:bg-[var(--md-sys-color-surface-container-low)]/75 lg:flex-row lg:items-center lg:justify-between lg:gap-5"
      >
        <div class="flex min-w-0 flex-1 items-center gap-3.5">
          <button
            type="button"
            class="shrink-0 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
            :aria-label="topic.title"
            @click="openTopic(topic)"
          >
            <CreatorWorkCover
              :cover-url="topic.coverImage"
              :type="topic.type === 'QUESTION' ? 'QUESTION' : 'FORUM'"
              size="md"
              show-type-badge
              :test-id="`creator-topic-cover-${topic.id}`"
            />
          </button>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex h-5 items-center gap-1 rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                <UIcon :name="topic.type === 'QUESTION' ? 'i-lucide-circle-help' : 'i-lucide-hash'" class="size-3 text-[var(--md-sys-color-primary)]" />
                {{ topic.boardName }}
              </span>
              <span :class="['inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold', statusClass(topic.status)]">
                {{ t(`forum.manage.status.${topic.status}`) }}
              </span>
              <span
                v-if="topic.type === 'QUESTION'"
                class="inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium"
                :class="topic.solved
                  ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                  : 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]'"
              >
                <UIcon :name="topic.solved ? 'i-lucide-circle-check' : 'i-lucide-circle-help'" class="size-3" />
                {{ topic.solved ? t('forum.badge.solved') : t('forum.badge.question') }}
              </span>
              <span
                v-if="topic.featured"
                class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)] px-2 text-[11px] font-medium text-[var(--md-sys-color-on-primary-container)]"
              >
                <UIcon name="i-lucide-sparkles" class="size-3" />
                {{ t('forum.badge.featured') }}
              </span>
              <span
                v-if="topic.pinnedScope !== 'NONE'"
                class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-[11px] font-medium text-[var(--md-sys-color-on-secondary-container)]"
              >
                <UIcon name="i-lucide-pin" class="size-3" />
                {{ t('forum.badge.pinned') }}
              </span>
              <span
                v-if="topic.locked"
                class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-highest)] px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]"
              >
                <UIcon name="i-lucide-lock-keyhole" class="size-3" />
                {{ t('forum.badge.locked') }}
              </span>
            </div>

            <button
              type="button"
              class="block max-w-full truncate text-left text-sm font-semibold leading-5 text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)] sm:text-base"
              @click="openTopic(topic)"
            >
              {{ topic.title }}
            </button>

            <p class="line-clamp-1 text-xs leading-4 text-[var(--md-sys-color-on-surface-variant)]">
              {{ topicSecondaryLine(topic) }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-2.5 lg:shrink-0 lg:justify-end lg:gap-5 lg:border-t-0 lg:pt-0">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span class="inline-flex items-center gap-1 tabular-nums" :title="t('forum.stats.views', { count: topic.viewCount })">
              <UIcon name="i-lucide-eye" class="size-3.5 opacity-75" />
              {{ n(topic.viewCount) }}
            </span>
            <span class="inline-flex items-center gap-1 tabular-nums" :title="t('forum.stats.replies', { count: topic.replyCount })">
              <UIcon name="i-lucide-message-circle" class="size-3.5 opacity-75" />
              {{ n(topic.replyCount) }}
            </span>
            <span class="inline-flex items-center gap-1 tabular-nums" :title="t('creator.metrics.favorites')">
              <UIcon name="i-lucide-bookmark" class="size-3.5 opacity-75" />
              {{ n(topic.favoriteCount) }}
            </span>
            <span class="inline-flex items-center gap-1 text-[var(--md-sys-color-on-surface-variant)]/85">
              <UIcon name="i-lucide-clock" class="size-3.5 opacity-70" />
              {{ formatMessageTime(topic.createdAt) }}
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <button
              v-if="topic.status === 'DRAFT'"
              type="button"
              data-testid="creator-topic-publish"
              :disabled="busyIds.includes(topic.id)"
              class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-primary)] transition-opacity hover:opacity-90 disabled:opacity-50"
              @click="publishTopic(topic)"
            >
              <UIcon name="i-lucide-send" class="size-3.5" />
              {{ t('forum.manage.publish') }}
            </button>
            <button
              type="button"
              data-testid="creator-topic-edit"
              class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90"
              @click="editTopic(topic)"
            >
              <UIcon name="i-lucide-pencil" class="size-3.5" />
              {{ t('forum.manage.edit') }}
            </button>
            <button
              v-if="topic.status === 'PUBLISHED'"
              type="button"
              :data-testid="`creator-topic-view-${topic.id}`"
              class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
              :title="t('forum.manage.view')"
              :aria-label="t('forum.manage.view')"
              @click="viewTopic(topic)"
            >
              <UIcon name="i-lucide-eye" class="size-4" />
            </button>
            <span v-else :title="t('forum.manage.viewUnavailable')" class="inline-grid size-9 shrink-0">
              <button
                type="button"
                disabled
                :data-testid="`creator-topic-view-disabled-${topic.id}`"
                :aria-label="t('forum.manage.viewUnavailable')"
                class="grid size-9 cursor-not-allowed place-items-center rounded-full text-[var(--md-sys-color-outline)]/60"
              >
                <UIcon name="i-lucide-eye-off" class="size-4" />
              </button>
            </span>
            <button
              type="button"
              data-testid="creator-topic-delete"
              :disabled="busyIds.includes(topic.id)"
              class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-error)] disabled:opacity-50"
              :title="t('forum.manage.delete')"
              :aria-label="t('forum.manage.delete')"
              @click="confirmDeleteId = topic.id"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </button>
          </div>
        </div>
      </article>

      <div v-if="hasMore" class="flex flex-col items-center gap-2 border-t border-[var(--md-sys-color-outline-variant)]/50 py-3.5">
        <p v-if="moreError" data-testid="creator-topics-more-error" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
          {{ t('forum.loadFailed') }}
        </p>
        <button
          type="button"
          data-testid="creator-topics-load-more"
          :disabled="loadingMore"
          class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-50"
          @click="loadMore"
        >
          {{ loadingMore ? t('forum.loadingMore') : t('forum.loadMore') }}
        </button>
      </div>
    </section>

    <EmptyState
      v-else-if="empty"
      plain
      data-testid="creator-topics-empty"
      icon="i-lucide-message-square-dashed"
      :message="t('forum.manage.empty')"
    />

    <ConfirmDialog
      :open="confirmDeleteId !== null"
      :message="t('forum.manage.deleteConfirm')"
      :submitting="confirmBusy"
      confirm-test-id="forum-confirm-submit"
      test-id="forum-confirm-dialog"
      @confirm="confirmDelete"
      @close="confirmDeleteId = null"
    />
  </div>
</template>
