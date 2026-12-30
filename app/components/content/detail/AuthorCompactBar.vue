<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { ArticleAuthorView } from '../../../features/content/api/articleDetail'

const props = defineProps<{
  author: ArticleAuthorView
  i18nPrefix?: string
  /** 关注请求进行中：避免重复触发 */
  followBusy?: boolean
  /** 当前登录用户即作者本人：图标按钮换"用户中心"，主按钮换"发布文章" */
  isSelf?: boolean
  /** 站点关闭全部投稿品类时禁用发布按钮 */
  composeDisabled?: boolean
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

const { t, te } = useI18n()
const prefix = computed(() => props.i18nPrefix ?? 'video.detail')
function authorText(key: string): string {
  const scopedKey = `${prefix.value}.author.${key}`
  return te(scopedKey) ? t(scopedKey) : t(`video.detail.author.${key}`)
}
const followLabel = computed(() => authorText(props.author.followed ? 'followed' : 'follow'))
const avatarUrl = computed(() => safeImageUrl(props.author.avatarUrl))
const failedImage = ref('')
watch(avatarUrl, () => { failedImage.value = '' })
function markImageFailed(source: string) {
  failedImage.value = source
}
</script>

<template>
  <section data-testid="author-compact-bar" class="flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] bg-white p-3 sm:p-4 dark:bg-slate-900 shadow-xs lg:hidden">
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
        <img v-if="avatarUrl && avatarUrl !== failedImage" v-image-failure="markImageFailed" data-testid="author-compact-avatar" class="size-11 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-slate-800 shadow-xs" :src="avatarUrl" :alt="author.nickname" loading="lazy" decoding="async">
        <div v-else data-testid="author-compact-avatar" class="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 shadow-xs">
          <UIcon name="i-lucide-user" class="size-5" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <h2 class="truncate text-sm font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">{{ author.nickname }}</h2>
            <LevelBadge :level="author.level" size="sm" />
          </div>
          <p class="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{{ author.bio || t('user.emptyBio') }}</p>
        </div>
      </button>

      <md-icon-button
        v-if="isSelf"
        data-testid="author-compact-user-center"
        type="button"
        class="author-compact__icon shrink-0"
        :aria-label="authorText('userCenter')"
        :title="authorText('userCenter')"
        @click="emit('view-user-center')"
      >
        <UIcon name="i-lucide-settings" class="size-4" />
      </md-icon-button>

      <md-icon-button
        v-else
        data-testid="author-compact-message"
        type="button"
        class="author-compact__icon shrink-0"
        :aria-label="authorText('directMessage')"
        :title="authorText('directMessage')"
        @click="emit('direct-message')"
      >
        <UIcon name="i-lucide-mail" class="size-4" />
      </md-icon-button>

      <md-filled-tonal-button
        v-if="isSelf"
        data-testid="author-compact-compose"
        type="button"
        class="author-compact__cta shrink-0"
        :disabled="composeDisabled || undefined"
        :aria-disabled="composeDisabled ? 'true' : undefined"
        @click="!composeDisabled && emit('compose-article')"
      >
        {{ authorText('composeArticle') }}
      </md-filled-tonal-button>

      <md-filled-button
        v-else
        data-testid="author-compact-follow"
        type="button"
        class="author-compact__cta shrink-0"
        :class="{ 'author-compact__cta--tonal': author.followed }"
        :disabled="followBusy"
        :aria-pressed="author.followed ? 'true' : 'false'"
        @click="emit('follow-toggle')"
      >
        <UIcon slot="icon" :name="author.followed ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4" />
        {{ followLabel }}
      </md-filled-button>
    </template>
  </section>
</template>

<style scoped>
/* 紧凑条里按钮高度跟原来一致（34px），不然这一行会被 md-* 默认的 40px 顶高 */
.author-compact__icon {
  --md-icon-button-icon-size: 1rem;
  --md-icon-button-state-layer-width: 2.125rem;
  --md-icon-button-state-layer-height: 2.125rem;
}

.author-compact__cta {
  --md-filled-button-container-height: 2.125rem;
  --md-filled-tonal-button-container-height: 2.125rem;
  --md-filled-button-label-text-size: 0.75rem;
  --md-filled-tonal-button-label-text-size: 0.75rem;
}

.author-compact__cta--tonal {
  --md-filled-button-container-color: var(--md-sys-color-secondary-container);
  --md-filled-button-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-hover-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-focus-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-pressed-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-icon-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-filled-button-pressed-icon-color: var(--md-sys-color-on-secondary-container);
}
</style>
