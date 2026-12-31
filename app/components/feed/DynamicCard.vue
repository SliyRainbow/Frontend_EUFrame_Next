<script setup lang="ts">
/**
 * 动态流里的一条动态，结构对齐 B 站：
 *   头部 —— 头像、昵称、「16分钟前 · 投稿了视频」，右上角 ⋯ 菜单（取消关注 / 复制链接）；
 *   正文 —— 作品是内嵌横卡，帖子是图文（标题 + 摘要 + 九宫格 + 标签）；
 *   底栏 —— 分享、评论、点赞（作品）/ 收藏（帖子）。
 *
 * 只负责展示与发出意图；点赞、取消关注这些带副作用的事交给上层（时间线状态层），
 * 这样同一条动态的状态只有一份，不会出现卡片里「已赞」、列表快照里没赞。
 * 外观遵守内容卡片的约定：底色取卡片令牌、边界只靠色差，悬停不上浮、不加阴影。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UMdMenuItem } from '../ui/UMdMenu.vue'
import DynamicTopicBody from './DynamicTopicBody.vue'
import DynamicWorkAttachment from './DynamicWorkAttachment.vue'
import { formatCount } from '../../features/content/presentation/feedMappers'
import { resolveArticleDetailRoute } from '../../features/content/presentation/articleDetailRoute'
import { followingEntryHref, type FollowingEntry } from '../../features/discovery/model/followingTimeline'
import { formatRelativeTime } from '../../utils/relativeTime'

const props = defineProps<{
  entry: FollowingEntry
  /** 点赞/收藏请求在途：按钮暂不响应，免得连点发出一串翻转 */
  reacting?: boolean
}>()

const emit = defineEmits<{
  react: [entry: FollowingEntry]
  share: [href: string]
  unfollow: [author: { id: string, name: string }]
}>()

const { t, locale } = useI18n()

const author = computed(() => props.entry.kind === 'CONTENT'
  ? {
      id: String(props.entry.content.authorId),
      name: props.entry.content.authorNickname?.trim() || t('user.fallbackName', { id: props.entry.content.authorId }),
      avatar: props.entry.content.authorAvatar ?? ''
    }
  : {
      id: props.entry.topic.author.id,
      name: props.entry.topic.author.displayName,
      avatar: props.entry.topic.author.avatarUrl
    })

const href = computed(() => followingEntryHref(props.entry, (type, id) => resolveArticleDetailRoute(type, id)))
const actionLabel = computed(() => t(`feed.following.action.${props.entry.kind === 'CONTENT' ? props.entry.content.type : 'FORUM_TOPIC'}`))
const publishedLabel = computed(() => formatRelativeTime(props.entry.publishedAt, t))

const reaction = computed(() => props.entry.kind === 'CONTENT'
  ? { active: props.entry.liked, count: props.entry.content.likeCount, icon: 'i-lucide-thumbs-up', label: t('feed.following.footer.like') }
  : { active: props.entry.favorited, count: props.entry.topic.favoriteCount, icon: 'i-lucide-star', label: t('feed.following.footer.favorite') })
const commentCount = computed(() => props.entry.kind === 'CONTENT' ? props.entry.content.commentCount : props.entry.topic.replyCount)

const menuItems = computed<UMdMenuItem[]>(() => [
  { key: 'copy', label: t('feed.following.menu.copyLink'), icon: 'i-lucide-link' },
  { key: 'unfollow', label: t('feed.following.menu.unfollow'), icon: 'i-lucide-user-minus', danger: true }
])

function onMenu(item: UMdMenuItem) {
  if (item.key === 'unfollow') emit('unfollow', { id: author.value.id, name: author.value.name })
  else if (item.key === 'copy' && href.value) emit('share', href.value)
}
</script>

<template>
  <article
    data-testid="dynamic-card"
    :data-kind="entry.kind"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 pb-2 pt-4 sm:px-5"
  >
    <header class="flex items-start gap-3">
      <NuxtLink :to="`/user/${encodeURIComponent(author.id)}`" class="shrink-0" :aria-label="author.name">
        <img
          v-if="author.avatar"
          decoding="async"
          :src="author.avatar"
          :alt="author.name"
          class="size-10 rounded-full object-cover"
          loading="lazy"
        >
        <span v-else class="grid size-10 place-items-center rounded-full bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300">
          <UIcon name="i-lucide-user" class="size-5" />
        </span>
      </NuxtLink>
      <div class="min-w-0 flex-1">
        <NuxtLink
          :to="`/user/${encodeURIComponent(author.id)}`"
          data-testid="dynamic-card-author"
          class="block truncate text-[0.9375rem] font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
        >{{ author.name }}</NuxtLink>
        <p data-testid="dynamic-card-meta" class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
          <time :datetime="entry.publishedAt">{{ publishedLabel }}</time>
          <span aria-hidden="true"> · </span>{{ actionLabel }}
        </p>
      </div>
      <UMdMenu
        :items="menuItems"
        :aria-label="t('feed.following.menu.label')"
        test-id="dynamic-card-menu"
        trigger-class="size-8 rounded-full text-slate-400 transition-colors hover:bg-[var(--md-sys-color-surface-container)] hover:text-slate-600 dark:hover:text-slate-200"
        @select="onMenu"
      >
        <template #trigger>
          <UIcon name="i-lucide-more-horizontal" class="size-4" aria-hidden="true" />
        </template>
      </UMdMenu>
    </header>

    <!-- 正文与底栏缩进到昵称下方，和 B 站一样让头像单独成列；手机上屏幕窄，不缩进 -->
    <div class="mt-3 sm:pl-[3.25rem]">
      <DynamicWorkAttachment v-if="entry.kind === 'CONTENT' && href" :work="entry.content" :href="href" />
      <DynamicTopicBody v-else-if="entry.kind === 'FORUM_TOPIC' && href" :topic="entry.topic" :href="href" />
    </div>

    <footer
      data-testid="dynamic-card-actions"
      class="mt-2 grid grid-cols-3 text-[0.8125rem] text-slate-500 sm:pl-[3.25rem] dark:text-slate-400"
    >
      <button
        type="button"
        data-testid="dynamic-card-share"
        class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full transition-colors hover:bg-[var(--md-sys-color-surface-container)] hover:text-blue-600 dark:hover:text-blue-300"
        @click="href && emit('share', href)"
      >
        <UIcon name="i-lucide-share-2" class="size-4" />
        {{ t('feed.following.footer.share') }}
      </button>
      <NuxtLink
        v-if="href"
        :to="href"
        data-testid="dynamic-card-comment"
        class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full transition-colors hover:bg-[var(--md-sys-color-surface-container)] hover:text-blue-600 dark:hover:text-blue-300"
        :aria-label="`${t('feed.following.footer.comment')} ${commentCount}`"
      >
        <UIcon name="i-lucide-message-square" class="size-4" />
        <span class="tabular-nums">{{ commentCount ? formatCount(commentCount, locale) : t('feed.following.footer.comment') }}</span>
      </NuxtLink>
      <button
        type="button"
        data-testid="dynamic-card-react"
        class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full transition-colors hover:bg-[var(--md-sys-color-surface-container)] disabled:opacity-60"
        :class="reaction.active ? 'text-[var(--md-sys-color-primary)]' : 'hover:text-blue-600 dark:hover:text-blue-300'"
        :aria-pressed="reaction.active"
        :aria-label="`${reaction.label} ${reaction.count}`"
        :disabled="reacting"
        @click="emit('react', entry)"
      >
        <UIcon :name="reaction.icon" class="size-4" />
        <span class="tabular-nums">{{ reaction.count ? formatCount(reaction.count, locale) : reaction.label }}</span>
      </button>
    </footer>
  </article>
</template>
