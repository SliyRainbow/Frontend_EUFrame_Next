<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { ArticleAuthorView } from '../../../features/content/api/article-detail'

const props = defineProps<{
  author: ArticleAuthorView
  i18nPrefix?: string
  /** 关注请求进行中：避免重复触发 */
  followBusy?: boolean
  /** 当前登录用户即作者本人：图标按钮换"用户中心"，主按钮换"发布文章" */
  isSelf?: boolean
  /** 详情加载中：仅显示结构占位，不暴露真实操作按钮 */
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'follow-toggle'): void
  (e: 'direct-message'): void
  (e: 'compose-article'): void
  (e: 'view-user-center'): void
  /** 点击头像 / 昵称：跳转到该作者的公开主页 */
  (e: 'view-author'): void
}>()

const { t } = useI18n()
const prefix = computed(() => props.i18nPrefix ?? 'video.detail')
const followLabel = computed(() => props.author.followed ? t(`${prefix.value}.author.followed`) : t(`${prefix.value}.author.follow`))
const avatarUrl = computed(() => safeImageUrl(props.author.avatarUrl))
</script>

<template>
  <section data-testid="author-compact-bar" class="flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:hidden">
    <template v-if="loading">
      <div data-testid="author-compact-skeleton" class="contents" aria-hidden="true">
        <div class="size-12 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div class="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div class="h-9 w-16 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
    </template>
    <template v-else>
    <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" :aria-label="author.nickname" @click="emit('view-author')">
      <img v-if="avatarUrl" data-testid="author-compact-avatar" class="size-12 shrink-0 rounded-full object-cover" :src="avatarUrl" :alt="author.nickname">
      <div v-else data-testid="author-compact-avatar" class="grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-user" class="size-5" />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <h2 class="truncate text-base font-bold text-slate-900 transition hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300">{{ author.nickname }}</h2>
          <LevelBadge :level="author.level" size="sm" />
        </div>
        <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{{ author.bio }}</p>
      </div>
    </button>
    <button
      v-if="isSelf"
      data-testid="author-compact-user-center"
      type="button"
      class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-100 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-300"
      :aria-label="t(`${prefix}.author.userCenter`)"
      @click="emit('view-user-center')"
    >
      <UIcon name="i-lucide-user-cog" class="size-4" />
    </button>
    <button
      v-else
      data-testid="author-compact-message"
      type="button"
      class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-100 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-300"
      :aria-label="t(`${prefix}.author.directMessage`)"
      @click="emit('direct-message')"
    >
      <UIcon name="i-lucide-mail" class="size-4" />
    </button>
    <button
      v-if="isSelf"
      data-testid="author-compact-compose"
      type="button"
      disabled
      aria-disabled="true"
      class="h-9 shrink-0 cursor-not-allowed rounded-lg bg-slate-100 px-4 text-sm font-semibold text-slate-400 dark:bg-slate-800 dark:text-slate-500"
    >
      {{ t(`${prefix}.author.composeArticle`) }}
    </button>
    <button
      v-else
      data-testid="author-compact-follow"
      type="button"
      :disabled="followBusy"
      :aria-pressed="author.followed ? 'true' : 'false'"
      class="h-9 shrink-0 rounded-lg px-4 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed"
      :class="author.followed
        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
        : 'bg-blue-500 text-white hover:bg-blue-400'"
      @click="emit('follow-toggle')"
    >
      {{ followLabel }}
    </button>
    </template>
  </section>
</template>
