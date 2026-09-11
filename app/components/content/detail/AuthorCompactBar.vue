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
const followLabel = computed(() => props.author.followed ? (t(`${prefix.value}.author.followed`) || '已关注') : (t(`${prefix.value}.author.follow`) || '关注'))
const avatarUrl = computed(() => safeImageUrl(props.author.avatarUrl))
</script>

<template>
  <section data-testid="author-compact-bar" class="flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs lg:hidden">
    <template v-if="loading">
      <div data-testid="author-compact-skeleton" class="contents" aria-hidden="true">
        <div class="size-11 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div class="h-8.5 w-8.5 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        <div class="h-8.5 w-16 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
      </div>
    </template>
    <template v-else>
      <button type="button" class="flex min-w-0 flex-1 items-center gap-2.5 text-left group cursor-pointer" :aria-label="author.nickname" @click="emit('view-author')">
        <img v-if="avatarUrl" data-testid="author-compact-avatar" class="size-11 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-slate-800 shadow-xs" :src="avatarUrl" :alt="author.nickname">
        <div v-else data-testid="author-compact-avatar" class="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 shadow-xs">
          <UIcon name="i-lucide-user" class="size-5" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <h2 class="truncate text-sm font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">{{ author.nickname }}</h2>
            <LevelBadge :level="author.level" size="sm" />
          </div>
          <p class="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{{ author.bio || '暂无个人签名' }}</p>
        </div>
      </button>

      <button
        v-if="isSelf"
        data-testid="author-compact-user-center"
        type="button"
        class="grid size-8.5 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        :aria-label="t(`${prefix}.author.userCenter`)"
        @click="emit('view-user-center')"
      >
        <UIcon name="i-lucide-settings" class="size-3.5" />
      </button>

      <button
        v-else
        data-testid="author-compact-message"
        type="button"
        class="grid size-8.5 shrink-0 place-items-center rounded-full border border-slate-200/90 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        :aria-label="t(`${prefix}.author.directMessage`)"
        @click="emit('direct-message')"
      >
        <UIcon name="i-lucide-mail" class="size-3.5" />
      </button>

      <button
        v-if="isSelf"
        data-testid="author-compact-compose"
        type="button"
        disabled
        aria-disabled="true"
        class="h-8.5 shrink-0 cursor-not-allowed rounded-full bg-slate-100 px-3.5 text-xs font-semibold text-slate-400 dark:bg-slate-800 dark:text-slate-500"
      >
        {{ t(`${prefix}.author.composeArticle`) || '发布文章' }}
      </button>

      <button
        v-else
        data-testid="author-compact-follow"
        type="button"
        :disabled="followBusy"
        :aria-pressed="author.followed ? 'true' : 'false'"
        class="h-8.5 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold transition-all duration-200 active:scale-95 disabled:cursor-not-allowed shadow-xs"
        :class="author.followed
          ? 'border border-slate-200/80 bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700'
          : 'bg-blue-600 text-white hover:bg-blue-500 hover:shadow-blue-500/25 shadow-sm'"
        @click="emit('follow-toggle')"
      >
        <UIcon :name="author.followed ? 'i-lucide-check' : 'i-lucide-plus'" class="size-3.5" />
        <span>{{ followLabel }}</span>
      </button>
    </template>
  </section>
</template>
