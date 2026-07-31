<script setup lang="ts">
/**
 * 视频详情右侧栏的"作者名片"。视觉语言对齐用户公开主页 (ProfileHero)：
 *   - 16:4 banner + 头像底部 overlap，圆形 ring-4
 *   - 等级用 LevelBadge（分档配色），与 /user/[id] 主页同款；不再用灰色 "LV1" 文本
 *   - 操作按钮采用 slate-outline / slate-900 实心两态，与 ProfileHero 的关注/私信按钮形状一致
 *   - 边框 / 圆角 / 阴影统一为 rounded-lg + shadow-sm，避免沿用旧 rounded-xl shadow-md 与全站脱节
 *
 * 因为侧栏宽度 ~20rem，仍然保留"竖向、居中"的整体布局，不强行套用 ProfileHero 的左右栏。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import { safeImageUrl, safeUrl } from '../../../composables/ui/useSafeUrl'
import type { ArticleAuthorView } from '../../../features/content/api/article-detail'

const props = defineProps<{
  author: ArticleAuthorView
  i18nPrefix?: string
  /** 关注请求进行中：避免重复触发 */
  followBusy?: boolean
  /** 当前登录用户即作者本人：把"关注/私信"换成"发布文章/用户中心"，避免给自己发私信 */
  isSelf?: boolean
  /** 详情加载中：保留卡片尺寸但隐藏真实作者与操作 */
  loading?: boolean
}>()

const emit = defineEmits<{
  (e: 'follow-toggle'): void
  (e: 'direct-message'): void
  (e: 'compose-article'): void
  (e: 'view-user-center'): void
  /** 点击作者头像 / 昵称：跳转到该作者的公开主页 */
  (e: 'view-author'): void
}>()

const { t, te } = useI18n()
const prefix = computed(() => props.i18nPrefix ?? 'video.detail')
const followLabel = computed(() => props.author.followed ? t(`${prefix.value}.author.followed`) : t(`${prefix.value}.author.follow`))
const avatarUrl = computed(() => safeImageUrl(props.author.avatarUrl))

/**
 * 优先用 `video.detail.author.stats.{key}` 的本地化文案；
 * 后端塞了未知 key 时回退到 stat.label（保留中文兜底，避免空白）。
 */
function statLabel(stat: ArticleAuthorView['stats'][number]): string {
  if (!stat.key) return stat.label
  const i18nKey = `${prefix.value}.author.stats.${stat.key}`
  return te(i18nKey) ? t(i18nKey) : stat.label
}
</script>

<template>
  <section data-testid="author-profile-card" class="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div v-if="loading" data-testid="author-profile-skeleton" aria-hidden="true">
      <div class="h-40 animate-pulse bg-slate-200 dark:bg-slate-800" />
      <div class="px-4 pb-4 text-center">
        <div class="mx-auto -mt-12 size-24 animate-pulse rounded-full bg-slate-200 ring-4 ring-white shadow-md dark:bg-slate-800 dark:ring-slate-900" />
        <div class="mx-auto mt-3 h-5 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="mx-auto mt-2 h-3 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="mt-4 grid grid-cols-3 gap-2"><div v-for="n in 3" :key="n" class="space-y-1.5"><div class="mx-auto h-5 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="mx-auto h-3 w-8 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div></div>
        <div class="mt-4 grid grid-cols-2 gap-2"><div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" /><div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" /></div>
      </div>
    </div>
    <template v-else>
    <!--
      banner：侧栏宽度 ~20rem，如果跟用户主页一样用 16:4 aspect-ratio 会塌成 ~70px 的细条；
      这里给固定 h-40 (160px)，约占卡片 35–40%，视觉密度更接近 /user/[id] 主页那种横幅，
      避免"banner 太矮"的违和感。
    -->
    <div class="relative h-40 bg-slate-100 dark:bg-slate-800">
      <img v-if="author.coverUrl" data-testid="author-cover-image" class="h-full w-full object-cover" :src="safeUrl(author.coverUrl)" alt="">
      <div v-else data-testid="author-cover-fallback" class="grid h-full w-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-image-off" class="size-6" />
      </div>
    </div>
    <div class="px-4 pb-4 text-center">
      <button type="button" class="block w-full text-center" :aria-label="author.nickname" @click="emit('view-author')">
        <img v-if="avatarUrl" data-testid="author-avatar-image" class="relative z-10 mx-auto -mt-12 size-24 rounded-full object-cover ring-4 ring-white shadow-md transition hover:ring-blue-200 dark:ring-slate-900 dark:hover:ring-blue-900" :src="avatarUrl" :alt="author.nickname">
        <div v-else data-testid="author-avatar-fallback" class="relative z-10 mx-auto -mt-12 grid size-24 place-items-center rounded-full bg-white text-slate-400 ring-4 ring-white shadow-md transition hover:ring-blue-200 dark:bg-slate-900 dark:text-slate-500 dark:ring-slate-900 dark:hover:ring-blue-900">
          <UIcon name="i-lucide-user" class="size-10" />
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <h2 class="text-lg font-bold text-slate-900 transition hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300">{{ author.nickname }}</h2>
          <LevelBadge :level="author.level" size="sm" />
        </div>
      </button>
      <p
        :class="[
          'mt-2 line-clamp-2 text-sm',
          author.bio ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400'
        ]"
      >{{ author.bio }}</p>
      <div class="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div v-for="stat in author.stats" :key="stat.key ?? stat.label">
          <div class="font-bold text-slate-900 tabular-nums dark:text-slate-100">{{ stat.value }}</div>
          <div class="text-xs text-slate-400">{{ statLabel(stat) }}</div>
        </div>
      </div>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <button
          v-if="isSelf"
          data-testid="author-profile-compose"
          type="button"
          disabled
          aria-disabled="true"
          class="inline-flex h-9 cursor-not-allowed items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-4 text-sm font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500"
        >
          <UIcon name="i-lucide-pen-square" class="size-3.5" />
          {{ t(`${prefix}.author.composeArticle`) }}
        </button>
        <button
          v-else
          data-testid="author-profile-follow"
          type="button"
          :disabled="followBusy"
          :aria-pressed="author.followed ? 'true' : 'false'"
          class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-4 text-sm font-semibold transition disabled:cursor-not-allowed"
          :class="author.followed
            ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'"
          @click="emit('follow-toggle')"
        >
          <UIcon :name="author.followed ? 'i-lucide-user-check' : 'i-lucide-user-plus'" class="size-3.5" />
          {{ followLabel }}
        </button>
        <button
          v-if="isSelf"
          data-testid="author-profile-user-center"
          type="button"
          class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="emit('view-user-center')"
        >
          <UIcon name="i-lucide-settings" class="size-3.5" />
          {{ t(`${prefix}.author.userCenter`) }}
        </button>
        <button
          v-else
          data-testid="author-profile-message"
          type="button"
          class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="emit('direct-message')"
        >
          <UIcon name="i-lucide-mail" class="size-3.5" />
          {{ t(`${prefix}.author.directMessage`) }}
        </button>
      </div>
    </div>
    </template>
  </section>
</template>
