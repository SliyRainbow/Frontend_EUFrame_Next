<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { useForumSubjectSearch } from '../../composables/forum/useForumSubjectSearch'
import { forumSubjectRoute, FORUM_SUBJECT_MAX_LENGTH, type ForumSubject } from '../../features/forum/model/subject'

const props = withDefaults(defineProps<{ items: ForumSubject[], loaded?: boolean, pending: boolean, error: unknown, activeId: string | null }>(), { loaded: true })
const emit = defineEmits<{ retry: [] }>()
const { t, n } = useI18n()
const query = ref('')
const searching = computed(() => Boolean(query.value.trim()))
const results = useForumSubjectSearch(query, searching)
const rows = computed(() => searching.value ? results.items.value : props.items)
const pending = computed(() => searching.value ? results.pending.value : props.pending)
const showLoading = computed(() => searching.value ? results.pending.value && !rows.value.length : (!props.loaded || props.pending) && !rows.value.length)
const error = computed(() => searching.value ? results.error.value : props.error)
function retry() { if (searching.value) void results.retry(); else emit('retry') }
</script>

<template>
  <section class="forum-subjects" data-testid="forum-subject-discovery" :aria-label="t('forum.subject.popular')">
    <h2 class="forum-subjects__heading">
      <UIcon name="i-lucide-hash" class="size-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
      {{ t('forum.subject.popular') }}
    </h2>
    <label class="forum-subjects__search">
      <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
      <input v-model="query" type="search" :maxlength="FORUM_SUBJECT_MAX_LENGTH" :aria-label="t('forum.subject.search')" :placeholder="t('forum.subject.search')" data-testid="forum-subject-discovery-search">
    </label>
    <LoadErrorState v-if="error" compact :message="t('common.loadFailed')" :pending="pending" @retry="retry" />
    <div v-else-if="showLoading" class="space-y-2" aria-hidden="true">
      <div v-for="i in 4" :key="i" class="ef-shimmer h-10 rounded-[var(--md-sys-shape-medium)]" />
    </div>
    <ul v-else-if="rows.length" class="forum-subjects__list">
      <li v-for="(item, index) in rows" :key="item.id">
        <NuxtLink :to="forumSubjectRoute(item.id)" :aria-current="item.id === activeId ? 'page' : undefined" class="forum-subjects__item" :data-testid="`forum-subject-discovery-${item.id}`">
          <span v-if="!searching && item.pinned" class="forum-subjects__rank" data-top aria-hidden="true">
            <UIcon name="i-lucide-pin" class="mx-auto size-3.5" />
          </span>
          <span v-else-if="!searching" class="forum-subjects__rank" :data-top="index < 3 || undefined" aria-hidden="true">{{ index + 1 }}</span>
          <span v-else class="forum-subjects__hash" aria-hidden="true">#</span>
          <span class="forum-subjects__name"><span class="sr-only"># </span>{{ item.name }}</span>
          <span v-if="item.pinned" class="forum-subjects__pinned">{{ t('forum.subject.pinned') }}</span>
          <span class="forum-subjects__count">{{ t('forum.subject.posts', { count: n(item.postCount) }) }}</span>
          <md-ripple />
        </NuxtLink>
      </li>
    </ul>
    <p v-else class="px-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('forum.subject.noResults') }}
    </p>
  </section>
</template>

<style scoped>
.forum-subjects { border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); padding: 1rem; color: var(--md-sys-color-on-surface); }
.forum-subjects__heading { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; padding-inline: 0.25rem; font-size: 0.875rem; font-weight: 600; }
.forum-subjects__search { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container); padding: 0.5rem 0.875rem; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), box-shadow var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-subjects__search:focus-within { background: var(--md-sys-color-surface-container-high); box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.forum-subjects__search input { min-width: 0; width: 100%; background: transparent; font-size: 0.8125rem; outline: none; }
.forum-subjects__list { display: grid; gap: 0.125rem; }
.forum-subjects__item { position: relative; display: flex; min-height: 2.625rem; align-items: center; gap: 0.625rem; overflow: hidden; border-radius: var(--md-sys-shape-small); padding: 0.375rem 0.625rem; font-size: 0.875rem; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-subjects__item[aria-current="page"] { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-subjects__item:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-subjects__rank, .forum-subjects__hash { width: 1.125rem; flex-shrink: 0; text-align: center; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.forum-subjects__rank[data-top] { color: var(--md-sys-color-primary); font-weight: 700; }
.forum-subjects__name { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.forum-subjects__pinned { flex-shrink: 0; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-primary-container); padding: 0.0625rem 0.4375rem; color: var(--md-sys-color-on-primary-container); font-size: 0.6875rem; font-weight: 600; line-height: 1.35; }
.forum-subjects__count { flex-shrink: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.forum-subjects__item[aria-current="page"] .forum-subjects__count { color: inherit; }
@media (hover: hover) {
  .forum-subjects__item:not([aria-current="page"]):hover { background: var(--md-sys-color-surface-container-high); }
}
@media (prefers-reduced-motion: reduce) {
  .forum-subjects__search,
  .forum-subjects__item { transition: none; }
}
</style>
