<script setup lang="ts">
/**
 * 个人主页评论卡片 —— Google Material 3 Expressive 互动与富媒体引用卡片。
 *
 * 针对真实社区高频短评（如“你好”“迟到的国庆节快乐”）补足三层信息厚度，同时保持双列同行高度齐整：
 * 1. 顶部单行身份与动作锚点：发言者头像 + 昵称 + 互动语境（发表了评论 / 回复了 @某人）+ 获赞胶囊与时间；
 * 2. 中部发言正文：短评正文采用 15.5px 中黑字重稳住视觉重心，不再插入额外引文条以免撑高单侧卡片导致同行留白；
 * 3. 底部内嵌富媒体作品卡：独立色调容器（surface-container-low + 细描边）配 92×60 横版封面
 *   （无封面时与全站 ContentCoverPlaceholder 保持统一：纯净中性底色 + 单枚分区图标，不加花纹装饰）、
 *    类型胶囊、作品原作者与一行简介摘要，彻底告别白底套白底的空洞感。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import SmileyText from '../shared/SmileyText.vue'
import { resolveArticleDetailRoute } from '../../features/content/presentation/articleDetailRoute'
import { formatContentDate } from '../../features/content/presentation/detailPresentation'
import { safeImageUrl } from '../../utils/safeUrl'
import { vImageFailure } from '../../utils/imageFailure'
import type { UserCommentVO } from '../../features/content/api/userContent'

const props = defineProps<{
  comment: UserCommentVO
  authorName?: string | null
  authorAvatar?: string | null
}>()

const { t, n } = useI18n()
const failedCover = ref('')
const failedAvatar = ref('')

const coverUrl = computed(() => safeImageUrl(props.comment.articleCover))
const avatarUrl = computed(() => safeImageUrl(props.authorAvatar))

const targetRoute = computed(() => {
  const path = resolveArticleDetailRoute(props.comment.articleType, props.comment.articleId)
  return path
    ? { path, query: { comment: String(props.comment.id) }, hash: `#comment-${props.comment.id}` }
    : null
})

interface ArticleTypeMeta {
  icon: string
  overlayIcon: string
  labelKey: string | null
  badgeClass: string
  playable: boolean
}

const ARTICLE_TYPE_META: Readonly<Record<string, ArticleTypeMeta>> = {
  VIDEO: {
    icon: 'i-lucide-film',
    overlayIcon: 'i-lucide-play',
    labelKey: 'pages.video.title',
    badgeClass: 'bg-[#d8e2ff] text-[#1a3a7c] dark:bg-[#1a3a7c]/60 dark:text-[#d8e2ff]',
    playable: true
  },
  GALLERY: {
    icon: 'i-lucide-image-off',
    overlayIcon: 'i-lucide-images',
    labelKey: 'pages.gallery.title',
    badgeClass: 'bg-[#ffddb3] text-[#5c3300] dark:bg-[#5c3300]/60 dark:text-[#ffddb3]',
    playable: false
  },
  MUSIC: {
    icon: 'i-lucide-music-2',
    overlayIcon: 'i-lucide-music',
    labelKey: 'pages.music.title',
    badgeClass: 'bg-[#ffd9e2] text-[#63122c] dark:bg-[#63122c]/60 dark:text-[#ffd9e2]',
    playable: true
  },
  LITERATURE: {
    icon: 'i-lucide-book-open',
    overlayIcon: 'i-lucide-book-open',
    labelKey: 'pages.literature.title',
    badgeClass: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
    playable: false
  },
  GAME: {
    icon: 'i-lucide-gamepad-2',
    overlayIcon: 'i-lucide-gamepad-2',
    labelKey: 'pages.games.title',
    badgeClass: 'bg-[#c4eed0] text-[#0f5223] dark:bg-[#0f5223]/60 dark:text-[#a8dab5]',
    playable: false
  }
}

const typeMeta = computed<ArticleTypeMeta>(() => {
  const key = props.comment.articleType?.trim().toUpperCase() ?? ''
  return ARTICLE_TYPE_META[key] ?? {
    icon: 'i-lucide-file-text',
    overlayIcon: 'i-lucide-file-text',
    labelKey: null,
    badgeClass: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
    playable: false
  }
})

const cleanSummary = computed(() => props.comment.articleSummary?.trim() || '')
const cleanAuthor = computed(() => props.comment.articleAuthorName?.trim() || '')
const cleanReplyUser = computed(() => props.comment.replyToUser?.trim() || '')
const likeCount = computed(() => Math.max(0, Number(props.comment.likeCount ?? 0)))
</script>

<template>
  <article
    data-testid="user-comment-item"
    class="group relative flex h-full flex-col justify-between rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] p-5 transition-colors dark:bg-[var(--md-sys-color-surface-container-high)]"
  >
    <NuxtLink
      v-if="targetRoute"
      :to="targetRoute"
      data-testid="user-comment-link"
      class="absolute inset-0 z-10 rounded-[24px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
      :aria-label="comment.articleTitle"
    />

    <!-- 上半区：发言者单行身份动作栏 + 发言正文 -->
    <div>
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
            <img
              v-if="avatarUrl && failedAvatar !== avatarUrl"
              :key="avatarUrl"
              v-image-failure="source => { failedAvatar = source }"
              loading="lazy"
              decoding="async"
              :src="avatarUrl"
              :alt="authorName || ''"
              class="h-full w-full object-cover"
            >
            <UIcon v-else :name="authorName ? 'i-lucide-user' : 'i-lucide-message-square-quote'" class="size-3.5" />
          </span>

          <div class="flex min-w-0 items-center gap-1.5 text-xs">
            <span v-if="authorName" class="truncate font-bold text-[var(--md-sys-color-on-surface)]">
              {{ authorName }}
            </span>
            <span v-if="authorName" aria-hidden="true" class="text-[var(--md-sys-color-outline)]">·</span>
            <template v-if="cleanReplyUser">
              <span class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t('userHome.repliedAction') }}</span>
              <span class="truncate font-semibold text-[var(--md-sys-color-primary)]">@{{ cleanReplyUser }}</span>
            </template>
            <span v-else class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('userHome.commentedAction') }}
            </span>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <span
            v-if="likeCount > 0"
            class="inline-flex items-center gap-1 rounded-full bg-[#ffd9e2]/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#8c1d40] dark:bg-[#63122c]/55 dark:text-[#ffd9e2]"
          >
            <UIcon name="i-lucide-heart" class="size-3" />
            {{ n(likeCount) }}
          </span>
          <time
            v-if="comment.createTime"
            :datetime="comment.createTime"
            class="text-xs font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ formatContentDate(comment.createTime) }}
          </time>
        </div>
      </div>

      <p class="mt-3 line-clamp-3 break-words text-[0.96875rem] font-medium leading-relaxed text-[var(--md-sys-color-on-surface)]">
        <SmileyText :text="comment.content" />
      </p>
    </div>

    <!-- 下半区：具有明确色阶对比的内嵌富媒体作品卡（92×60 横版封面 + 类型胶囊 + 作者与摘要） -->
    <div class="mt-4 flex items-center gap-3.5 rounded-[18px] bg-[var(--md-sys-color-surface-container-low)] p-2.5 ring-1 ring-[var(--md-sys-color-outline-variant)]/35 transition-colors group-hover:bg-[var(--md-sys-color-secondary-container)]/60 dark:bg-[var(--md-sys-color-surface-container)] dark:ring-white/6 dark:group-hover:bg-[var(--md-sys-color-surface-container-highest)]">
      <div class="relative grid h-[3.75rem] w-[5.75rem] shrink-0 place-items-center overflow-hidden rounded-[13px] bg-[var(--md-sys-color-surface-container)] text-slate-400 dark:bg-[var(--md-sys-color-surface-container-high)] dark:text-slate-500">
        <template v-if="coverUrl && failedCover !== coverUrl">
          <img
            :key="coverUrl"
            v-image-failure="source => { failedCover = source }"
            loading="lazy"
            decoding="async"
            :src="coverUrl"
            :alt="comment.articleTitle"
            class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          >
          <span
            v-if="typeMeta.playable"
            aria-hidden="true"
            class="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-black/55 text-white backdrop-blur-xs"
          >
            <UIcon :name="typeMeta.overlayIcon" class="size-2.5" />
          </span>
        </template>
        <UIcon v-else :name="typeMeta.icon" class="size-5" />
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 text-[11px]">
          <span
            v-if="typeMeta.labelKey"
            :class="['inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 leading-none font-semibold', typeMeta.badgeClass]"
          >
            {{ t(typeMeta.labelKey) }}
          </span>
          <span v-if="cleanAuthor" class="truncate font-medium text-[var(--md-sys-color-on-surface-variant)]">
            @{{ cleanAuthor }}
          </span>
          <span
            v-else-if="!cleanSummary && targetRoute"
            class="truncate text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('userHome.viewOriginalWork') }}
          </span>
        </div>

        <div class="mt-1 truncate text-sm font-bold text-[var(--md-sys-color-on-surface)] transition-colors group-hover:text-[var(--md-sys-color-primary)]">
          {{ comment.articleTitle }}
        </div>

        <p
          v-if="cleanSummary"
          class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ cleanSummary }}
        </p>
      </div>

      <span
        v-if="targetRoute"
        aria-hidden="true"
        class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] transition-colors group-hover:bg-[var(--md-sys-color-primary)] group-hover:text-[var(--md-sys-color-on-primary)] dark:bg-[var(--md-sys-color-surface-container-high)]"
      >
        <UIcon name="i-lucide-arrow-up-right" class="size-4" />
      </span>
    </div>
  </article>
</template>
