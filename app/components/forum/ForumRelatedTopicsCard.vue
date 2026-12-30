<script setup lang="ts">
/**
 * 论坛帖子详情「相关帖子」推荐卡片。
 *
 * 采用与全站详情侧栏「相关推荐」一致的单层卡片表面与扁平分隔列表（不嵌套内层子卡片背景块），
 * 每条按「标题（含可选状态角标）+ 单行摘要 + 可选右侧缩略图」与「作者头像昵称 · 时间 + 浏览/回复数」两层轻量排布。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import type { ForumTopicSummary } from '../../features/forum/api/forum'
import { formatContentCount } from '../../features/content/presentation/detailPresentation'
import { formatRelativeTime } from '../../utils/relativeTime'
import { safeImageUrl } from '../../utils/safeUrl'

const props = withDefaults(defineProps<{
  items: ForumTopicSummary[]
  loading?: boolean
}>(), {
  loading: false
})

const { t, locale } = useI18n()
const brokenCovers = ref<Record<string, boolean>>({})

watch(() => props.items.map(item => `${item.id}:${item.coverImage}`).join('|'), () => {
  brokenCovers.value = {}
})

interface TopicBadge {
  key: 'solved' | 'question' | 'featured'
  label: string
  className: string
}

function badgeOf(item: ForumTopicSummary): TopicBadge | null {
  if (item.type === 'QUESTION') {
    return item.solved
      ? {
          key: 'solved',
          label: t('forum.badge.solved'),
          className: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
        }
      : {
          key: 'question',
          label: t('forum.badge.question'),
          className: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
        }
  }
  if (item.featured) {
    return {
      key: 'featured',
      label: t('forum.badge.featured'),
      className: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
    }
  }
  return null
}

function coverOf(item: ForumTopicSummary): string {
  if (brokenCovers.value[item.id]) return ''
  return safeImageUrl(item.coverImage)
}

function markCoverBroken(id: string) {
  brokenCovers.value = { ...brokenCovers.value, [id]: true }
}

function excerptOf(item: ForumTopicSummary): string {
  const text = item.excerpt.trim()
  if (!text) return ''
  return text.replace(/\s+/g, '') === item.title.replace(/\s+/g, '') ? '' : text
}

function activityAt(item: ForumTopicSummary): string {
  return item.lastReplyAt || item.createdAt
}
</script>

<template>
  <section
    data-testid="forum-related"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900"
  >
    <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">
      {{ t('forum.topic.related') }}
    </h2>

    <div
      v-if="loading && !items.length"
      data-testid="forum-related-skeleton"
      class="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70"
      aria-hidden="true"
    >
      <div
        v-for="index in 3"
        :key="index"
        class="space-y-2 py-3 first:pt-1 last:pb-0"
      >
        <div class="ef-shimmer h-4 w-11/12 rounded-full" />
        <div class="ef-shimmer h-3 w-3/4 rounded-full" />
        <div class="flex items-center justify-between pt-0.5">
          <div class="flex items-center gap-1.5">
            <div class="ef-shimmer size-4 rounded-full" />
            <div class="ef-shimmer h-2.5 w-20 rounded-full" />
          </div>
          <div class="ef-shimmer h-2.5 w-14 rounded-full" />
        </div>
      </div>
    </div>

    <ul
      v-else
      class="mt-2 divide-y divide-slate-100 dark:divide-slate-800/70"
    >
      <li
        v-for="item in items"
        :key="item.id"
        class="min-w-0 py-1 first:pt-0 last:pb-0"
      >
        <NuxtLink
          :to="`/community/topic/${item.id}`"
          data-testid="forum-related-item"
          class="group -mx-2 block rounded-xl px-2 py-2 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] motion-reduce:transition-none dark:hover:bg-slate-800/55"
        >
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <h3
                data-testid="forum-related-title"
                class="line-clamp-2 break-words [overflow-wrap:anywhere] text-sm font-medium leading-snug text-slate-800 transition-colors group-hover:text-[var(--md-sys-color-primary)] motion-reduce:transition-none dark:text-slate-100"
              >
                <span
                  v-if="badgeOf(item)"
                  data-testid="forum-related-badge"
                  class="mr-1.5 inline-block rounded px-1.5 py-0.5 align-middle text-[10px] leading-none font-semibold"
                  :class="badgeOf(item)!.className"
                >{{ badgeOf(item)!.label }}</span>
                <span>{{ item.title }}</span>
              </h3>
              <p
                v-if="excerptOf(item)"
                data-testid="forum-related-excerpt"
                class="mt-1 line-clamp-1 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-slate-500 dark:text-slate-400"
              >
                {{ excerptOf(item) }}
              </p>
            </div>

            <span
              v-if="coverOf(item)"
              data-testid="forum-related-cover"
              class="relative mt-0.5 block h-13 w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container)] outline outline-1 -outline-offset-1 outline-[var(--md-sys-color-on-surface)]/8"
              aria-hidden="true"
            >
              <img
                :src="coverOf(item)"
                alt=""
                loading="lazy"
                decoding="async"
                class="size-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
                @error="markCoverBroken(item.id)"
              >
            </span>
          </div>

          <div class="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
            <div class="flex min-w-0 flex-1 items-center gap-1.5">
              <ContentPublisherAvatar :src="item.author.avatarUrl" class="!size-4" />
              <span
                data-testid="forum-related-author"
                class="truncate text-slate-500 dark:text-slate-400"
              >
                {{ item.author.displayName }}
              </span>
              <span aria-hidden="true" class="shrink-0 opacity-60">·</span>
              <time
                data-testid="forum-related-time"
                :datetime="activityAt(item)"
                class="shrink-0 tabular-nums"
              >
                {{ formatRelativeTime(activityAt(item), t) }}
              </time>
            </div>

            <div class="ml-auto flex shrink-0 items-center gap-2.5 tabular-nums">
              <span
                data-testid="forum-related-views"
                class="inline-flex items-center gap-1"
                :title="t('forum.feed.views', { count: formatContentCount(item.viewCount, locale) })"
                :aria-label="t('forum.feed.views', { count: formatContentCount(item.viewCount, locale) })"
              >
                <UIcon name="i-lucide-eye" class="size-3" aria-hidden="true" />
                {{ formatContentCount(item.viewCount, locale) }}
              </span>
              <span
                data-testid="forum-related-replies"
                class="inline-flex items-center gap-1"
                :title="t('forum.stats.replies', { count: formatContentCount(item.replyCount, locale) })"
                :aria-label="t('forum.stats.replies', { count: formatContentCount(item.replyCount, locale) })"
              >
                <UIcon name="i-lucide-message-circle" class="size-3" aria-hidden="true" />
                {{ formatContentCount(item.replyCount, locale) }}
              </span>
            </div>
          </div>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
