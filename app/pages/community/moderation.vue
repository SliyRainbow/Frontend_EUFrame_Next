<script setup lang="ts">
/**
 * 版主待审队列：我管的版块里待审的帖子，先到先审。
 *
 * 为什么要单独一页：论坛列表流只查 PUBLISHED，非 EDITOR 的版主在前台根本看不到本版待审帖，
 * 而 /admin/forum 那一段被 SecurityConfig 限成 EDITOR，版主也进不去。
 * 处置动作不在这里做——点进帖子详情，那里有完整的治理菜单和上下文。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import ForumTopicItem from '../../components/forum/ForumTopicItem.vue'
import ForumTopicItemSkeleton from '../../components/forum/ForumTopicItemSkeleton.vue'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useSeo } from '../../composables/ui/useSeo'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { fetchModerationQueue } from '../../services/forum/moderation'
import type { ForumTopicSummary } from '../../services/forum/forum'

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

// 队列内容因人而异且随处置即时变化，不做 SSR：挂载后按当前登录态拉
useSeo({ title: () => t('forum.moderation.queue.title'), robots: 'noindex,nofollow' })

const { hasAnyAuthority, load } = useForumModeration()
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
let mounted = false

const items = ref<ForumTopicSummary[]>([])
const cursor = ref<string | null>(null)
const hasMore = ref(false)
const pending = ref(true)
const loadingMore = ref(false)
const failed = ref(false)

const empty = computed(() => !pending.value && !failed.value && items.value.length === 0)

async function loadPage(append = false) {
  if (!hasAnyAuthority.value || (append && (pending.value || loadingMore.value || !hasMore.value))) return
  const request = reads.begin(true)
  if (append) loadingMore.value = true
  else pending.value = true
  failed.value = false
  try {
    const page = await fetchModerationQueue({ cursor: append ? cursor.value ?? undefined : undefined }, { apiBase, signal: request.signal })
    if (!request.current()) return
    items.value = append ? [...items.value, ...page.items] : page.items
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch {
    if (request.current()) failed.value = true
  } finally {
    if (request.current()) {
      pending.value = false
      loadingMore.value = false
    }
    request.finish()
  }
}

async function initialize() {
  const request = reads.begin(true)
  // 权限先就位：没有任何治理权限时不必发队列请求（后端也会 403）
  try {
    await load(true)
    if (!request.current()) return
    if (hasAnyAuthority.value) await loadPage()
    else pending.value = false
  } finally {
    request.finish()
  }
}

watch(sessionKey, () => {
  items.value = []
  cursor.value = null
  hasMore.value = false
  pending.value = mounted
  loadingMore.value = false
  failed.value = false
  if (mounted) void initialize()
}, { flush: 'sync' })

onMounted(() => {
  mounted = true
  void initialize()
})
</script>

<template>
  <div data-testid="forum-moderation-queue">
    <PageHeader
      icon="i-lucide-clipboard-check"
      :title="t('forum.moderation.queue.title')"
      :description="t('forum.moderation.queue.description')"
    />

    <section class="mt-2 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div v-if="pending" class="p-1" aria-hidden="true">
        <ForumTopicItemSkeleton v-for="n in 4" :key="n" />
      </div>

      <EmptyState v-else-if="!hasAnyAuthority" :message="t('forum.moderation.queue.noAuthority')" class="py-12" />

      <div v-else-if="failed" class="flex flex-col items-center gap-3 py-12 text-slate-400">
        <p class="text-sm">{{ t('forum.loadFailed') }}</p>
        <button type="button" data-testid="forum-queue-retry" class="text-sm text-blue-600 hover:underline" @click="loadPage()">
          {{ t('forum.retry') }}
        </button>
      </div>

      <EmptyState v-else-if="empty" :message="t('forum.moderation.queue.empty')" class="py-12" />

      <template v-else>
        <div class="divide-y divide-slate-50 px-2 dark:divide-slate-800/60">
          <ForumTopicItem v-for="topic in items" :key="topic.id" :topic="topic" />
        </div>
        <div v-if="hasMore" class="flex justify-center py-4">
          <button
            type="button"
            data-testid="forum-queue-load-more"
            :disabled="loadingMore"
            class="h-10 rounded-full bg-slate-100 px-5 text-sm text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            @click="loadPage(true)"
          >
            {{ loadingMore ? t('forum.loadingMore') : t('forum.loadMore') }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>
