<script setup lang="ts">
/**
 * 我的帖子收藏：论坛收藏（forum.topic_favorite）的读取入口，按收藏时间倒序。
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 * 作品类收藏在个人主页"收藏"tab（content 域），两者数据源不同、刻意分开。
 */
import { onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import ForumTopicItem from '../../components/forum/ForumTopicItem.vue'
import ForumTopicItemSkeleton from '../../components/forum/ForumTopicItemSkeleton.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchForumFavorites, type ForumTopicSummary } from '../../services/forum/forum'

definePageMeta({})

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { isAuthenticated } = useAuthSession()

useSeo({ title: () => t('forum.favoritesPage.title'), robots: 'noindex,nofollow' })

const items = ref<ForumTopicSummary[]>([])
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)
const pending = ref(false)
const loadingMore = ref(false)
const loaded = ref(false)

async function load() {
  pending.value = true
  try {
    const page = await fetchForumFavorites({}, { apiBase })
    items.value = page.items
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
    loaded.value = true
  } finally {
    pending.value = false
  }
}

async function loadMore() {
  if (!hasMore.value || !nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const page = await fetchForumFavorites({ cursor: nextCursor.value }, { apiBase })
    items.value = [...items.value, ...page.items]
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } finally {
    loadingMore.value = false
  }
}

onMounted(() => {
  if (isAuthenticated.value) void load()
})
</script>

<template>
  <section
    data-testid="account-favorites"
    class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900"
  >
    <header class="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
      <h1 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('forum.favoritesPage.title') }}</h1>
      <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{{ t('forum.favoritesPage.description') }}</p>
    </header>

    <div v-if="pending && !loaded" data-testid="account-favorites-loading" class="p-2" aria-hidden="true">
      <ForumTopicItemSkeleton v-for="n in 6" :key="n" />
    </div>

    <EmptyState
      v-else-if="loaded && !items.length"
      :message="t('forum.favoritesPage.empty')"
      class="py-10"
    />

    <template v-else-if="items.length">
      <div class="divide-y divide-slate-50 px-2 dark:divide-slate-800/60">
        <ForumTopicItem v-for="topic in items" :key="topic.id" :topic="topic" />
      </div>
      <div v-if="hasMore" class="flex justify-center py-3">
        <button
          type="button"
          data-testid="account-favorites-load-more"
          :disabled="loadingMore"
          class="h-9 rounded-full bg-slate-100 px-4 text-sm text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:text-slate-300"
          @click="loadMore"
        >
          {{ loadingMore ? t('forum.loadingMore') : t('forum.loadMore') }}
        </button>
      </div>
    </template>
  </section>
</template>
