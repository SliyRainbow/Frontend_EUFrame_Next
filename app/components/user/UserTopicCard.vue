<script setup lang="ts">
/**
 * 个人主页动态（发帖）与帖子收藏卡片 —— Google Material 3 Expressive / Google Discover 原生信息卡规范。
 *
 * 设计特征：
 * - 在 surface-container-low 底板上使用纯净明亮的 surface-container-lowest（暗色为 surface-container-high）24px 大圆角卡片；
 * - 摒弃生硬的内部 <hr> 分割线，通过分组色彩角标、17px 醒目标题、14px 舒适正文摘要、96×96 圆角缩略图与底部 M3 胶囊指标芯片建立层级。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import { formatContentDate } from '../../features/content/presentation/detailPresentation'
import { safeImageUrl } from '../../utils/safeUrl'
import { vImageFailure } from '../../utils/imageFailure'
import type { ForumTopicSummary } from '../../features/forum/api/forum'
import { formatForumScore, forumScoreIcon } from '../../features/forum/presentation/score'

const props = withDefaults(defineProps<{
  topic: ForumTopicSummary
  showAuthor?: boolean
}>(), {
  showAuthor: false
})

const { t, n } = useI18n()
const failedCover = ref('')
const cover = computed(() => safeImageUrl(props.topic.coverImage))
const displayTime = computed(() => props.topic.createdAt || props.topic.lastReplyAt)

const leadIconMeta = computed(() => {
  if (props.topic.type === 'QUESTION') {
    return props.topic.solved
      ? {
          icon: 'i-lucide-circle-check',
          cls: 'bg-[#c4eed0] text-[#0f5223] dark:bg-[#0f5223]/55 dark:text-[#a8dab5]'
        }
      : {
          icon: 'i-lucide-circle-help',
          cls: 'bg-[#ffddb3] text-[#4e2600] dark:bg-[#4e2600]/55 dark:text-[#ffddb3]'
        }
  }
  if (props.topic.featured) {
    return {
      icon: 'i-lucide-sparkles',
      cls: 'bg-[#ffd9e2] text-[#5e1129] dark:bg-[#5e1129]/55 dark:text-[#ffd9e2]'
    }
  }
  return {
    icon: 'i-lucide-messages-square',
    cls: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
  }
})

const badges = computed(() => {
  const list: Array<{ key: string, label: string, icon: string, cls: string }> = []
  if (props.topic.pinnedScope !== 'NONE') {
    list.push({
      key: 'pinned',
      label: t('forum.badge.pinned'),
      icon: 'i-lucide-pin',
      cls: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
    })
  }
  if (props.topic.featured) {
    list.push({
      key: 'featured',
      label: t('forum.badge.featured'),
      icon: 'i-lucide-sparkles',
      cls: 'bg-[#ffd9e2] text-[#5e1129] dark:bg-[#5e1129]/55 dark:text-[#ffd9e2]'
    })
  }
  if (props.topic.type === 'QUESTION') {
    list.push(props.topic.solved
      ? {
          key: 'solved',
          label: t('forum.badge.solved'),
          icon: 'i-lucide-circle-check',
          cls: 'bg-[#c4eed0] text-[#0f5223] dark:bg-[#0f5223]/55 dark:text-[#a8dab5]'
        }
      : {
          key: 'question',
          label: t('forum.badge.question'),
          icon: 'i-lucide-circle-help',
          cls: 'bg-[#ffddb3] text-[#4e2600] dark:bg-[#4e2600]/55 dark:text-[#ffddb3]'
        })
  }
  if (props.topic.locked) {
    list.push({
      key: 'locked',
      label: t('forum.badge.locked'),
      icon: 'i-lucide-lock-keyhole',
      cls: 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
    })
  }
  return list
})
</script>

<template>
  <NuxtLink
    :to="`/community/topic/${topic.id}`"
    data-testid="user-topic-card"
    class="group flex h-full flex-col justify-between gap-4 rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] p-5 text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-secondary-container)]/35 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] dark:bg-[var(--md-sys-color-surface-container-high)] dark:hover:bg-[var(--md-sys-color-surface-container-highest)]"
  >
    <div class="space-y-3">
      <!-- Google Discover 风格频道/来源头栏 -->
      <div class="flex items-center gap-2.5">
        <ContentPublisherAvatar v-if="showAuthor" :src="topic.author.avatarUrl" class="size-8 shrink-0" />
        <span v-else :class="['grid size-8 shrink-0 place-items-center rounded-xl', leadIconMeta.cls]">
          <UIcon :name="leadIconMeta.icon" class="size-4" />
        </span>

        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
          <template v-if="showAuthor">
            <span class="max-w-[8rem] truncate text-[0.8125rem] font-bold text-[var(--md-sys-color-on-surface)]">
              {{ topic.author.displayName }}
            </span>
            <span v-if="topic.boardName" aria-hidden="true" class="text-[var(--md-sys-color-on-surface-variant)] opacity-50">·</span>
          </template>
          <span
            v-if="topic.boardName"
            :class="[
              'max-w-[10rem] truncate',
              showAuthor
                ? 'font-medium text-[var(--md-sys-color-on-surface-variant)]'
                : 'text-[0.8125rem] font-bold text-[var(--md-sys-color-on-surface)]'
            ]"
          >
            {{ topic.boardName }}
          </span>
          <template v-if="displayTime">
            <span aria-hidden="true" class="text-[var(--md-sys-color-on-surface-variant)] opacity-50">·</span>
            <time :datetime="displayTime" class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {{ formatContentDate(displayTime) }}
            </time>
          </template>
        </div>

        <div v-if="badges.length" class="flex shrink-0 items-center gap-1.5">
          <span
            v-for="badge in badges"
            :key="badge.key"
            :class="['inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[0.6875rem] font-bold', badge.cls]"
          >
            <UIcon :name="badge.icon" class="size-3 shrink-0" />
            <span>{{ badge.label }}</span>
          </span>
        </div>
      </div>

      <!-- 正文与 96×96 圆角方图混排 -->
      <div class="flex items-start gap-4">
        <div class="min-w-0 flex-1">
          <h3 class="line-clamp-2 text-base font-bold leading-snug tracking-tight text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)] sm:text-[1.0625rem]">
            {{ topic.title }}
          </h3>
          <p
            v-if="topic.excerpt"
            class="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ topic.excerpt }}
          </p>
        </div>

        <span
          v-if="cover && failedCover !== cover"
          class="size-22 shrink-0 overflow-hidden rounded-[18px] bg-[var(--md-sys-color-surface-container)] sm:size-24"
          aria-hidden="true"
        >
          <img
            :key="cover"
            v-image-failure="source => { failedCover = source }"
            :src="cover"
            alt=""
            loading="lazy"
            decoding="async"
            class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          >
        </span>
      </div>
    </div>

    <!-- 无分割线的 M3 胶囊指标底栏 -->
    <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
      <div v-if="topic.labels.length" class="flex min-w-0 flex-wrap items-center gap-1.5">
        <span
          v-for="label in topic.labels.slice(0, 2)"
          :key="label.id"
          class="max-w-[8.5rem] truncate rounded-full bg-[var(--md-sys-color-surface-container-low)] px-2.5 py-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] dark:bg-[var(--md-sys-color-surface-container)]"
        >
          #{{ label.name }}
        </span>
      </div>

      <div class="ml-auto flex items-center gap-2 tabular-nums">
        <span
          class="inline-flex h-7 items-center gap-1 px-1.5 text-[var(--md-sys-color-on-surface-variant)]"
          :title="t('forum.feed.views', { count: n(topic.viewCount) })"
        >
          <UIcon name="i-lucide-eye" class="size-3.5 opacity-75" />
          <span>{{ n(topic.viewCount) }}</span>
        </span>

        <span
          v-if="topic.favoriteCount > 0"
          class="inline-flex h-7 items-center gap-1 px-1 text-[var(--md-sys-color-on-surface-variant)]"
        >
          <UIcon name="i-lucide-bookmark" class="size-3.5 opacity-75" />
          <span>{{ n(topic.favoriteCount) }}</span>
        </span>

        <span
          class="inline-flex h-7 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-low)] px-2.5 font-semibold text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]"
          :aria-label="t('forum.stats.replies', { count: n(topic.replyCount) })"
        >
          <UIcon name="i-lucide-message-circle" class="size-3.5 opacity-75" />
          <span>{{ n(topic.replyCount) }}</span>
        </span>

        <span
          v-if="topic.scoreTotal"
          data-testid="forum-topic-score"
          class="inline-flex h-7 items-center gap-1 rounded-full px-2.5 font-bold"
          :class="topic.scoreTotal > 0
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
            : 'bg-[var(--md-sys-color-surface-container)] font-medium text-[var(--md-sys-color-on-surface-variant)]'"
        >
          <UIcon :name="forumScoreIcon(topic.scoreTotal)" class="size-3.5" aria-hidden="true" />
          <span>{{ formatForumScore(topic.scoreTotal) }}</span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
