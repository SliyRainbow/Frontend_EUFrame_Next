<script setup lang="ts">
/**
 * 创作者中心·我的帖子：全部状态（草稿/待审/已发布/被驳回/已隐藏）的列表与管理。
 * 编辑统一跳创作者发帖编辑器（?topic=id 进入编辑模式）；草稿可直接发布；删除为软删。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRuntimeConfig } from '#imports'
import CreatorMobileTabs from '../../components/creator/CreatorMobileTabs.vue'
import ForumConfirmDialog from '../../components/forum/ForumConfirmDialog.vue'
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
} from '../../services/forum/forum'
import { formatMessageTime } from '../../utils/message-time'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const feedback = useFeedback()
const { sessionKey, isAuthenticated } = useAuthSession()

useSeo({ title: () => t('forum.manage.title'), robots: 'noindex,nofollow' })

const STATUS_TABS: Array<ForumTopicStatus | ''> = ['', 'PUBLISHED', 'PENDING', 'DRAFT', 'REJECTED', 'HIDDEN']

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
  if (status === 'PUBLISHED') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'REJECTED') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
  if (status === 'PENDING') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
}

function openTopic(topic: ForumTopicSummary) {
  if (topic.status === 'PUBLISHED') {
    void navigateTo(`/community/topic/${topic.id}`)
    return
  }
  editTopic(topic)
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
  <div data-testid="creator-topics-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />

    <header class="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ t('forum.manage.title') }}</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('forum.manage.description') }}</p>
      </div>
      <button
        type="button"
        data-testid="creator-topics-compose"
        class="inline-flex h-9 items-center gap-1.5 rounded-full bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 dark:bg-blue-500"
        @click="navigateTo('/creator/new?type=FORUM')"
      >
        <UIcon name="i-lucide-pen-line" class="size-4" />
        {{ t('forum.manage.compose') }}
      </button>
    </header>

    <nav data-testid="creator-topics-status-tabs" class="flex flex-wrap gap-1.5">
      <button
        v-for="status in STATUS_TABS"
        :key="status || 'all'"
        type="button"
        :data-testid="`creator-topics-tab-${status || 'all'}`"
        :class="[
          'rounded-full px-3.5 py-1.5 text-xs transition-colors',
          activeStatus === status
            ? 'bg-blue-600 font-semibold text-white dark:bg-blue-500'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
        ]"
        @click="switchStatus(status)"
      >
        {{ status ? t(`forum.manage.status.${status}`) : t('forum.manage.statusAll') }}
      </button>
    </nav>

    <div v-if="pending" data-testid="creator-topics-loading" class="space-y-2">
      <div v-for="index in 6" :key="index" class="ef-shimmer h-16 rounded-md" />
    </div>

    <section
      v-else-if="error"
      data-testid="creator-topics-error"
      class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-md border border-rose-200 bg-rose-50 p-5 text-center dark:border-rose-900/50 dark:bg-rose-950/30"
    >
      <p class="text-sm text-rose-700 dark:text-rose-200">{{ t('forum.loadFailed') }}</p>
      <button type="button" class="h-9 rounded-md bg-rose-600 px-4 text-sm font-semibold text-white" @click="load">
        {{ t('forum.retry') }}
      </button>
    </section>

    <section
      v-else-if="items.length"
      data-testid="creator-topics-list"
      class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <article
        v-for="topic in items"
        :key="topic.id"
        data-testid="creator-topic-row"
        class="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
      >
        <div class="min-w-0 flex-1 basis-56">
          <button
            type="button"
            class="block max-w-full truncate text-left text-sm font-semibold text-slate-900 transition-colors hover:text-blue-600 dark:text-slate-100"
            @click="openTopic(topic)"
          >
            {{ topic.title }}
          </button>
          <p class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span class="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{{ topic.boardName }}</span>
            <span>{{ t('forum.stats.replies', { count: topic.replyCount }) }}</span>
            <span>{{ t('forum.stats.views', { count: topic.viewCount }) }}</span>
            <span>{{ formatMessageTime(topic.createdAt) }}</span>
          </p>
        </div>
        <span :class="['inline-flex shrink-0 rounded-full px-2 py-1 text-xs font-semibold', statusClass(topic.status)]">
          {{ t(`forum.manage.status.${topic.status}`) }}
        </span>
        <div class="flex shrink-0 items-center gap-1.5">
          <button
            v-if="topic.status === 'DRAFT'"
            type="button"
            data-testid="creator-topic-publish"
            :disabled="busyIds.includes(topic.id)"
            class="h-8 rounded-full bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 dark:bg-blue-500"
            @click="publishTopic(topic)"
          >
            {{ t('forum.manage.publish') }}
          </button>
          <button
            type="button"
            data-testid="creator-topic-edit"
            class="h-8 rounded-full bg-slate-100 px-3 text-xs text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            @click="editTopic(topic)"
          >
            {{ t('forum.manage.edit') }}
          </button>
          <button
            type="button"
            data-testid="creator-topic-delete"
            :disabled="busyIds.includes(topic.id)"
            class="h-8 rounded-full px-3 text-xs text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-60 dark:hover:bg-red-950/40"
            @click="confirmDeleteId = topic.id"
          >
            {{ t('forum.manage.delete') }}
          </button>
        </div>
      </article>

      <div v-if="hasMore" class="flex flex-col items-center gap-2 py-3">
        <p v-if="moreError" data-testid="creator-topics-more-error" role="alert" class="text-sm text-rose-600 dark:text-rose-300">
          {{ t('forum.loadFailed') }}
        </p>
        <button
          type="button"
          data-testid="creator-topics-load-more"
          :disabled="loadingMore"
          class="h-9 rounded-full bg-slate-100 px-4 text-sm text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:text-slate-300"
          @click="loadMore"
        >
          {{ loadingMore ? t('forum.loadingMore') : t('forum.loadMore') }}
        </button>
      </div>
    </section>

    <section
      v-else-if="empty"
      data-testid="creator-topics-empty"
      class="flex min-h-44 flex-col items-center justify-center gap-2 rounded-md border border-slate-200 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900"
    >
      <UIcon name="i-lucide-message-square-dashed" class="size-6 text-slate-400" />
      <p class="text-sm text-slate-500 dark:text-slate-400">{{ t('forum.manage.empty') }}</p>
    </section>

    <ForumConfirmDialog
      :open="confirmDeleteId !== null"
      :message="t('forum.manage.deleteConfirm')"
      :submitting="confirmBusy"
      @confirm="confirmDelete"
      @close="confirmDeleteId = null"
    />
  </div>
</template>
