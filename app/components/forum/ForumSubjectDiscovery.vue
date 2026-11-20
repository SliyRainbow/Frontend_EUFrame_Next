<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { useForumSubjectSearch } from '../../composables/forum/useForumSubjectSearch'
import { forumSubjectRoute, FORUM_SUBJECT_MAX_LENGTH, type ForumSubject } from '../../features/forum/model/forum-subject'

const props = defineProps<{ items: ForumSubject[]; pending: boolean; error: unknown; activeId: string | null }>()
const emit = defineEmits<{ retry: [] }>()
const { t, n } = useI18n()
const query = ref('')
const searching = computed(() => Boolean(query.value.trim()))
const results = useForumSubjectSearch(query, searching)
const rows = computed(() => searching.value ? results.items.value : props.items)
const pending = computed(() => searching.value ? results.pending.value : props.pending)
const error = computed(() => searching.value ? results.error.value : props.error)
function retry() { if (searching.value) void results.retry(); else emit('retry') }
</script>

<template>
  <section class="rounded-xl bg-[var(--md-sys-color-surface-container-low)] p-4" data-testid="forum-subject-discovery" :aria-label="t('forum.subject.popular')">
    <h2 class="mb-3 flex items-center gap-2 text-sm font-semibold"><UIcon name="i-lucide-hash" class="size-4" aria-hidden="true" />{{ t('forum.subject.popular') }}</h2>
    <input v-model="query" type="search" :maxlength="FORUM_SUBJECT_MAX_LENGTH" :aria-label="t('forum.subject.search')" :placeholder="t('forum.subject.search')" class="mb-3 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" data-testid="forum-subject-discovery-search">
    <LoadErrorState v-if="error" compact :message="t('forum.subject.loadFailed')" :pending="pending" @retry="retry" />
    <div v-else-if="pending && !rows.length" class="space-y-2" aria-hidden="true"><div v-for="i in 3" :key="i" class="ef-shimmer h-10 rounded-lg" /></div>
    <ul v-else-if="rows.length" class="space-y-1">
      <li v-for="item in rows" :key="item.id"><NuxtLink :to="forumSubjectRoute(item.id)" :aria-current="item.id === activeId ? 'page' : undefined" class="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-[var(--md-sys-color-surface-container-high)]" :data-testid="`forum-subject-discovery-${item.id}`"><span class="min-w-0 break-words"># {{ item.name }}</span><span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.subject.posts', { count: n(item.postCount) }) }}</span></NuxtLink></li>
    </ul>
    <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.subject.noResults') }}</p>
  </section>
</template>
