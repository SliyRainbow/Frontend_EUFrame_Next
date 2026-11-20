<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ForumBoard, ForumTopicFilter, ForumTopicSort } from '../../features/forum/api/forum'
import { groupForumBoards } from '../../features/forum/presentation/forum-board-groups'

const props = withDefaults(defineProps<{
  boards: ForumBoard[]
  activeBoard: string | null
  filter: ForumTopicFilter
  sort: ForumTopicSort
  loading?: boolean
  subject?: string | null
}>(), { loading: false, subject: null })
const { t, n } = useI18n()
const groups = computed(() => groupForumBoards(props.boards))
function destination(slug: string) {
  return { path: '/community', query: {
    ...(slug ? { board: slug } : {}),
    ...(props.filter !== 'all' ? { filter: props.filter } : {}),
    ...(props.sort !== 'latest-reply' ? { sort: props.sort } : {}),
    ...(props.subject ? { subject: props.subject } : {})
  } }
}
</script>

<template>
  <nav data-testid="forum-board-navigation" class="forum-boards" :aria-label="t('forum.feed.exploreBoards')">
    <div class="forum-boards__heading">
      <h2>{{ t('forum.feed.exploreBoards') }}</h2>
      <NuxtLink to="/community/boards" :aria-label="t('forum.boards.directory')" :title="t('forum.boards.directory')" class="forum-boards__directory">
        <UIcon name="i-lucide-arrow-up-right" class="size-4" aria-hidden="true" />
      </NuxtLink>
    </div>
    <NuxtLink :to="destination('')" data-testid="forum-board-all" class="forum-boards__all" :aria-current="!activeBoard ? 'page' : undefined">
      <UIcon name="i-lucide-messages-square" class="size-4" aria-hidden="true" />
      {{ t('forum.boards.all') }}
    </NuxtLink>
    <div v-if="loading" aria-hidden="true">
      <div v-for="group in 3" :key="group" class="mt-5">
        <div class="ef-shimmer mx-2 h-3 w-16 rounded" />
        <div v-for="row in 2" :key="row" class="flex items-center gap-3 px-2 py-3">
          <span class="ef-shimmer size-9 rounded-xl" />
          <div class="flex-1 space-y-2"><div class="ef-shimmer h-4 w-2/3 rounded" /><div class="ef-shimmer h-3 w-full rounded" /></div>
        </div>
      </div>
    </div>
    <section v-for="group in groups" v-else :key="group.slug" class="forum-boards__group">
      <h3>{{ group.name || t('forum.boards.uncategorized') }}</h3>
      <NuxtLink
        v-for="board in group.boards"
        :key="board.id"
        :to="destination(board.slug)"
        :data-testid="`forum-board-link-${board.slug}`"
        :aria-current="activeBoard === board.slug ? 'page' : undefined"
        class="forum-boards__item"
      >
        <span class="forum-boards__icon"><UIcon :name="board.icon || 'i-lucide-message-square'" class="size-4" aria-hidden="true" /></span>
        <span class="forum-boards__body">
          <span class="forum-boards__name">{{ board.name }}</span>
          <span v-if="board.description" class="forum-boards__description">{{ board.description }}</span>
        </span>
        <span class="forum-boards__count">{{ t('forum.stats.topics', { count: n(board.topicCount) }) }}</span>
      </NuxtLink>
    </section>
  </nav>
</template>

<style scoped>
.forum-boards { border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); padding: 1rem; color: var(--md-sys-color-on-surface); }
.forum-boards__heading { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.75rem; padding-left: 0.5rem; }
.forum-boards__heading h2 { font-size: 0.875rem; font-weight: 600; }
.forum-boards__directory { display: grid; width: 2rem; height: 2rem; place-items: center; border-radius: var(--md-sys-shape-full); color: var(--md-sys-color-on-surface-variant); }
.forum-boards__all { display: flex; min-height: 2.75rem; align-items: center; gap: 0.75rem; border-radius: var(--md-sys-shape-small); padding-inline: 0.75rem; font-size: 0.875rem; }
.forum-boards__group { margin-top: 1rem; }
.forum-boards__group h3 { margin: 0 0.25rem 0.375rem; padding-inline: 0.25rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; }
.forum-boards__item { display: flex; min-height: 4.25rem; align-items: center; gap: 0.625rem; border-radius: var(--md-sys-shape-small); padding: 0.5rem; }
.forum-boards__icon { display: grid; width: 2.25rem; height: 2.25rem; flex-shrink: 0; place-items: center; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-boards__body { display: grid; min-width: 0; flex: 1; gap: 0.25rem; }
.forum-boards__name { font-size: 0.875rem; font-weight: 500; overflow-wrap: anywhere; }
.forum-boards__description { overflow: hidden; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; text-overflow: ellipsis; white-space: nowrap; }
.forum-boards__count { flex-shrink: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.forum-boards [aria-current="page"] { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-boards a:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
@media (hover: hover) {
  .forum-boards a:hover { background: var(--md-sys-color-surface-container-high); }
}
</style>
