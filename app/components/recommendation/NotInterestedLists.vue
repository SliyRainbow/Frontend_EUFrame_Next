<script setup lang="ts">
/**
 * 「不想看的内容」内页：屏蔽的标签、创作者，标过不感兴趣的作品，三块依次排开，每一项都能恢复。
 *
 * 只负责展示与发出意图，恢复的乐观更新与失败放回由调用方（useNotInterestedLists）负责。
 * 还没读到的一块显示占位，读到了但是空的显示一句「没有」，不整块藏起来——让人知道这里能管什么。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import ContentRecommendationCard from '../content/detail/ContentRecommendationCard.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { mapContentToRecommendation } from '../../features/content/presentation/feedMappers'
import type {
  DismissedArticlePage,
  MutedAuthor,
  MutedTag,
  NotInterestedTarget
} from '../../features/recommendation/model/recommendation'
import type { NotInterestedKind } from '../../composables/recommendation/useNotInterestedLists'
import type { ContentRecommendationItem } from '../../types/content'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { formatRelativeTime } from '../../utils/relativeTime'

const {
  articles,
  tagsError = null,
  tagsPending = false,
  authorsError = null,
  authorsPending = false,
  articlesError = null,
  articlesPending = false
} = defineProps<{
  tags: MutedTag[] | null
  authors: MutedAuthor[] | null
  articles: DismissedArticlePage | null
  tagsError?: unknown
  tagsPending?: boolean
  authorsError?: unknown
  authorsPending?: boolean
  articlesError?: unknown
  articlesPending?: boolean
  isRestoring: (kind: NotInterestedKind, id: string) => boolean
  restoringAll: boolean
}>()

const emit = defineEmits<{
  restore: [target: NotInterestedTarget]
  restoreAll: []
  page: [page: number]
  retryTags: []
  retryAuthors: []
  retryArticles: []
}>()

const { t, locale } = useI18n()

const articleRows = computed(() => (articles?.items ?? [])
  .map(entry => ({ item: mapContentToRecommendation(entry.content, locale.value), at: entry.dismissedAt }))
  .filter((row): row is { item: ContentRecommendationItem, at: string } => row.item !== null))

function authorName(author: MutedAuthor): string {
  return author.name || t('user.fallbackName', { id: author.id })
}
</script>

<template>
  <div data-testid="not-interested-lists" class="space-y-5">
    <section data-testid="not-interested-tags">
      <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('recommendation.muted.tags', { count: tags?.length ?? 0 }) }}
      </h3>
      <LoadErrorState
        v-if="tagsError != null"
        compact
        class="mt-2"
        data-testid="not-interested-tags-error"
        retry-test-id="not-interested-tags-retry"
        :pending="tagsPending"
        :message="resolveErrorMessage(tagsError, t, 'recommendation.muted.loadFailed')"
        @retry="emit('retryTags')"
      />
      <div v-if="tags === null && tagsError == null" class="ef-shimmer mt-2 h-8 w-2/3 rounded-full" aria-hidden="true" />
      <p v-else-if="tags && tags.length === 0" class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.muted.none') }}
      </p>
      <template v-else-if="tags">
        <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('recommendation.muted.tagsHint') }}
        </p>
        <md-chip-set class="mt-2 flex flex-wrap gap-2" :aria-label="t('recommendation.muted.tags', { count: tags.length })">
          <md-input-chip
            v-for="tag in tags"
            :key="tag.id"
            :data-testid="`not-interested-tag-${tag.id}`"
            :label="tag.name"
            :disabled="isRestoring('tag', tag.id) || undefined"
            :remove-only="true"
            :aria-label-remove="t('recommendation.muted.restoreNamed', { name: tag.name })"
            @remove.prevent="emit('restore', { kind: 'tag', id: tag.id, name: tag.name })"
          />
        </md-chip-set>
      </template>
    </section>

    <section data-testid="not-interested-authors">
      <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('recommendation.muted.authors', { count: authors?.length ?? 0 }) }}
      </h3>
      <LoadErrorState
        v-if="authorsError != null"
        compact
        class="mt-2"
        data-testid="not-interested-authors-error"
        retry-test-id="not-interested-authors-retry"
        :pending="authorsPending"
        :message="resolveErrorMessage(authorsError, t, 'recommendation.muted.loadFailed')"
        @retry="emit('retryAuthors')"
      />
      <div v-if="authors === null && authorsError == null" class="ef-shimmer mt-2 h-12 w-full rounded-[var(--md-sys-shape-large)]" aria-hidden="true" />
      <p v-else-if="authors && authors.length === 0" class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.muted.none') }}
      </p>
      <ul v-else-if="authors" class="mt-1">
        <li
          v-for="author in authors"
          :key="author.id"
          :data-testid="`not-interested-author-${author.id}`"
          class="flex items-center gap-3 rounded-[var(--md-sys-shape-large)] p-2 transition hover:bg-[var(--md-sys-color-surface-container-low)]"
        >
          <NuxtLink :to="`/user/${encodeURIComponent(author.id)}`" class="flex min-w-0 flex-1 items-center gap-3">
            <img v-if="author.avatarUrl" decoding="async" :src="author.avatarUrl" :alt="authorName(author)" class="size-9 rounded-full object-cover" loading="lazy">
            <span v-else class="grid size-9 place-items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-user" class="size-4" />
            </span>
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ authorName(author) }}</span>
              <time class="block text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="author.mutedAt">
                {{ formatRelativeTime(author.mutedAt, t) }}
              </time>
            </span>
          </NuxtLink>
          <md-text-button
            :data-testid="`not-interested-author-restore-${author.id}`"
            :disabled="isRestoring('author', author.id) || undefined"
            @click="emit('restore', { kind: 'author', id: author.id, name: authorName(author) })"
          >
            {{ t('recommendation.muted.restore') }}
          </md-text-button>
        </li>
      </ul>
    </section>

    <section data-testid="not-interested-articles">
      <div class="flex items-center justify-between gap-3">
        <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('recommendation.muted.articles', { count: articles?.totalElements ?? 0 }) }}
        </h3>
        <md-text-button
          v-if="articles && articles.totalElements > 0"
          data-testid="not-interested-articles-restore-all"
          :disabled="restoringAll || undefined"
          @click="emit('restoreAll')"
        >
          {{ t('recommendation.muted.restoreAll') }}
        </md-text-button>
      </div>
      <LoadErrorState
        v-if="articlesError != null"
        compact
        class="mt-2"
        data-testid="not-interested-articles-error"
        retry-test-id="not-interested-articles-retry"
        :pending="articlesPending"
        :message="resolveErrorMessage(articlesError, t, 'recommendation.muted.loadFailed')"
        @retry="emit('retryArticles')"
      />
      <div v-if="articles === null && articlesError == null" class="ef-shimmer mt-2 h-20 w-full rounded-[var(--md-sys-shape-large)]" aria-hidden="true" />
      <p v-else-if="articles && articles.totalElements === 0" class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.muted.none') }}
      </p>
      <template v-else-if="articles">
        <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('recommendation.muted.articlesHint') }}
        </p>
        <ul class="mt-1">
          <li
            v-for="row in articleRows"
            :key="row.item.id"
            :data-testid="`not-interested-article-${row.item.id}`"
            class="flex items-center gap-2 rounded-[var(--md-sys-shape-large)] p-2 transition hover:bg-[var(--md-sys-color-surface-container-low)]"
          >
            <ContentRecommendationCard class="min-w-0 flex-1" :item="row.item" />
            <time class="hidden shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)] sm:block" :datetime="row.at">
              {{ formatRelativeTime(row.at, t) }}
            </time>
            <md-text-button
              :data-testid="`not-interested-article-restore-${row.item.id}`"
              :disabled="isRestoring('article', row.item.id) || undefined"
              @click="emit('restore', { kind: 'article', id: row.item.id })"
            >
              {{ t('recommendation.muted.restore') }}
            </md-text-button>
          </li>
        </ul>
        <nav
          v-if="articles.totalPages > 1"
          class="mt-2 flex items-center justify-end gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]"
          :aria-label="t('recommendation.muted.pagination')"
        >
          <md-text-button data-testid="not-interested-articles-prev" :disabled="articlesPending || articles.page <= 1 || undefined" @click="emit('page', articles.page - 1)">
            {{ t('recommendation.muted.previous') }}
          </md-text-button>
          <span>{{ t('recommendation.muted.pageOf', { page: articles.page, total: articles.totalPages }) }}</span>
          <md-text-button data-testid="not-interested-articles-next" :disabled="articlesPending || articles.page >= articles.totalPages || undefined" @click="emit('page', articles.page + 1)">
            {{ t('recommendation.muted.next') }}
          </md-text-button>
        </nav>
      </template>
    </section>
  </div>
</template>
