<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 版块目录按业务分类展示简介、统计和访问条件，提供完整的版块浏览入口。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../components/ui/PageHeader.vue'
import ForumBreadcrumb from '../../components/forum/ForumBreadcrumb.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useSeo } from '../../composables/ui/useSeo'
import type { ForumBoard } from '../../features/forum/api/forum'
import { groupForumBoards } from '../../features/forum/presentation/boardGroups'

const { t } = useI18n()
useSeo({
  title: () => t('forum.boards.directoryTitle'),
  description: () => t('forum.boards.directoryDescription')
})

const { boards, pending, loaded, errorKey, load } = useForumBoards({ immediate: true })

const groups = computed(() => groupForumBoards(boards.value))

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
    <ForumBreadcrumb :current-label="t('forum.boards.directoryTitle')" class="pt-1" />
    <PageHeader
      icon="i-lucide-layout-list"
      :title="t('forum.boards.directoryTitle')"
      :description="t('forum.boards.directoryDescription')"
    />

    <div v-if="pending && !loaded" class="mt-3 grid gap-3 sm:grid-cols-2" aria-hidden="true">
      <div
        v-for="n in 6"
        :key="n"
        class="ef-shimmer h-28 rounded-[var(--md-sys-shape-large)]"
      />
    </div>

    <LoadErrorState v-else-if="errorKey && !boards.length" data-testid="forum-directory-error" :message="t(errorKey)" :pending="pending" @retry="load()" />
    <EmptyState v-else-if="!boards.length" plain :message="t('forum.empty')" class="py-12" />

    <template v-else>
      <section v-for="group in groups" :key="group.slug || 'uncategorized'" class="mt-6">
        <h2 class="px-1 text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ group.name || t('forum.boards.uncategorized') }}
        </h2>
        <div class="mt-2.5 grid gap-3 sm:grid-cols-2">
          <NuxtLink
            v-for="board in group.boards"
            :key="board.slug"
            :to="{ path: '/community', query: { board: board.slug } }"
            data-testid="forum-directory-board"
            class="forum-directory-card"
          >
            <span class="forum-directory-card__icon" aria-hidden="true">
              <UIcon :name="board.icon || 'i-lucide-message-square'" class="size-5" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-1.5">
                <span class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ board.name }}</span>
                <span
                  v-for="badge in accessBadges(board)"
                  :key="badge"
                  class="forum-directory-card__badge"
                >{{ badge }}</span>
              </p>
              <p v-if="board.description" class="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ board.description }}</p>
              <p class="mt-2 flex flex-wrap gap-3 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t('forum.stats.topics', { count: board.topicCount }) }}</span>
                <span>{{ t('forum.stats.replies', { count: board.replyCount }) }}</span>
              </p>
            </div>
            <UIcon name="i-lucide-chevron-right" class="mt-1 size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
            <md-ripple />
          </NuxtLink>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.forum-directory-card {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  padding: 1rem 1.125rem;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.forum-directory-card:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-directory-card__icon { display: grid; width: 2.75rem; height: 2.75rem; flex-shrink: 0; place-items: center; border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-directory-card__badge { border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); padding: 0.125rem 0.5rem; color: var(--md-sys-color-on-secondary-container); font-size: 0.6875rem; font-weight: 600; }
@media (hover: hover) {
  .forum-directory-card:hover { background: var(--md-sys-color-surface-container); }
}
@media (prefers-reduced-motion: reduce) {
  .forum-directory-card { transition: none; }
}
</style>
