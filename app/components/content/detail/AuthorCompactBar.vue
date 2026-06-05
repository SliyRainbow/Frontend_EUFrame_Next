<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import { safeUrl } from '../../../composables/ui/useSafeUrl'
import type { VideoAuthorDTO } from '../../../services/content/video-detail'

const props = defineProps<{
  author: VideoAuthorDTO
  /** 关注请求进行中：避免重复触发 */
  followBusy?: boolean
  /** 当前登录用户即作者本人：图标按钮换"用户中心"，主按钮换"发布文章" */
  isSelf?: boolean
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
const followLabel = computed(() => props.author.followed ? t('video.detail.author.followed') : t('video.detail.author.follow'))
</script>

<template>
  <section data-testid="author-compact-bar" class="flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:hidden">
    <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" :aria-label="author.nickname" @click="emit('view-author')">
      <img v-if="author.avatarUrl" data-testid="author-compact-avatar" class="size-12 shrink-0 rounded-full object-cover" :src="safeUrl(author.avatarUrl)" :alt="author.nickname">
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
      :aria-label="t('video.detail.author.userCenter')"
      @click="emit('view-user-center')"
    >
      <UIcon name="i-lucide-user-cog" class="size-4" />
    </button>
    <button
      v-else
      data-testid="author-compact-message"
      type="button"
      class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-100 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-300"
      :aria-label="t('video.detail.author.directMessage')"
      @click="emit('direct-message')"
    >
      <UIcon name="i-lucide-mail" class="size-4" />
    </button>
    <button
      v-if="isSelf"
      data-testid="author-compact-compose"
      type="button"
      class="h-9 shrink-0 rounded-lg bg-blue-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-400"
      @click="emit('compose-article')"
    >
      {{ t('video.detail.author.composeArticle') }}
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
  </section>
</template>
