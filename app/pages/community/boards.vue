<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 版块目录：按分类（老站 plate_cat）分组罗列全部版块。
 *
 * 侧栏的版块子菜单是扁平的，版块一多就读不出层次；这一页承担"总览"的角色：
 * 分类分组 + 简介 + 统计 + 权限门槛，点进去仍是 /community?board=slug 那条流。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useSeo } from '../../composables/ui/useSeo'
import type { ForumBoard } from '../../features/forum/api/forum'

const { t } = useI18n()
useSeo({
  title: () => t('forum.boards.directoryTitle'),
  description: () => t('forum.boards.directoryDescription')
})

const { boards, pending, loaded, errorKey, load } = useForumBoards({ immediate: true })

interface BoardGroup {
  slug: string
  name: string
  boards: ForumBoard[]
}

/**
 * 分组保持后端给的顺序（listBoards 已按 分类 sort → 版块 sort 排好），
 * 所以这里只做"相邻同分类归并"，不重新排序。未分类的一组放最后。
 */
const groups = computed<BoardGroup[]>(() => {
  const ordered: BoardGroup[] = []
  const index = new Map<string, BoardGroup>()
  for (const board of boards.value) {
    const key = board.categorySlug || ''
    let group = index.get(key)
    if (!group) {
      group = { slug: key, name: board.categoryName || t('forum.boards.uncategorized'), boards: [] }
      index.set(key, group)
      ordered.push(group)
    }
    group.boards.push(board)
  }
  return [
    ...ordered.filter(group => group.slug),
    ...ordered.filter(group => !group.slug)
  ]
})

/** 只在有门槛时给徽标：默认的"公开阅读 / 登录发帖"不值得占版面。 */
function accessBadges(board: ForumBoard): string[] {
  const badges: string[] = []
  if (board.viewAccess !== 'PUBLIC') badges.push(t(`forum.boards.viewAccess.${board.viewAccess}`))
  if (board.postAccess !== 'SIGNIN' && board.postAccess !== 'ALL') {
    badges.push(t(`forum.boards.postAccess.${board.postAccess}`))
  }
  return badges
}
</script>

<template>
  <div data-testid="forum-board-directory">
    <PageHeader
      icon="i-lucide-layout-list"
      :title="t('forum.boards.directoryTitle')"
      :description="t('forum.boards.directoryDescription')"
    />

    <div v-if="pending && !loaded" class="mt-2 grid gap-2 sm:grid-cols-2" aria-hidden="true">
      <div
        v-for="n in 6"
        :key="n"
        class="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
      />
    </div>

    <LoadErrorState v-else-if="errorKey && !boards.length" data-testid="forum-directory-error" :message="t(errorKey)" :pending="pending" @retry="load()" />
    <EmptyState v-else-if="!boards.length" :message="t('forum.empty')" class="py-12" />

    <template v-else>
    <section v-for="group in groups" :key="group.slug || 'uncategorized'" class="mt-4">
      <h2 class="px-1 text-sm font-bold text-slate-900 dark:text-slate-100">{{ group.name }}</h2>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <NuxtLink
          v-for="board in group.boards"
          :key="board.slug"
          :to="{ path: '/community', query: { board: board.slug } }"
          data-testid="forum-directory-board"
          class="flex items-start gap-3 rounded-2xl border border-slate-100 bg-white p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900 dark:hover:bg-slate-800/60"
        >
          <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-blue-400">
            <UIcon :name="board.icon || 'i-lucide-message-square'" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-1.5">
              <span class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ board.name }}</span>
              <span
                v-for="badge in accessBadges(board)"
                :key="badge"
                class="rounded bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-medium text-amber-600 dark:bg-amber-900/50 dark:text-amber-300"
              >{{ badge }}</span>
            </p>
            <p class="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{{ board.description }}</p>
            <p class="mt-1.5 flex gap-3 text-xs text-slate-400">
              <span>{{ t('forum.stats.topics', { count: board.topicCount }) }}</span>
              <span>{{ t('forum.stats.replies', { count: board.replyCount }) }}</span>
            </p>
          </div>
        </NuxtLink>
      </div>
    </section>
    </template>
  </div>
</template>
