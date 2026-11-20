<script setup lang="ts">
/**
 * 视频、音乐、图集等详情右侧栏的"作者名片"。视觉语言对齐现代社区设计：
 *   - 16:4 banner + 头像底部 overlap，圆形 ring-4
 *   - 等级用 LevelBadge，与个人中心一致
 *   - 关注按钮采用高对比度现代药丸/圆角设计，已关注态精致轻盈（带勾选图标与柔和背景）
 *   - 边框 / 圆角统一为 rounded-[var(--md-sys-shape-extra-large)]
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import { safeImageUrl } from '../../../utils/safe-url'
import { vImageFailure } from '../../../utils/image-failure'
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
const followLabel = computed(() => props.author.followed ? (t(`${prefix.value}.author.followed`) || '已关注') : (t(`${prefix.value}.author.follow`) || '关注'))
const avatarUrl = computed(() => safeImageUrl(props.author.avatarUrl))
const coverUrl = computed(() => safeImageUrl(props.author.coverUrl))
const failedImages = ref(new Set<string>())
watch([avatarUrl, coverUrl], () => { failedImages.value = new Set() })
function markImageFailed(source: string) {
  failedImages.value.add(source)
}

function statLabel(stat: ArticleAuthorView['stats'][number]): string {
  if (!stat.key) return stat.label
  const i18nKey = `${prefix.value}.author.stats.${stat.key}`
  return te(i18nKey) ? t(i18nKey) : stat.label
}
</script>

<template>
  <section data-testid="author-profile-card" class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
    <div v-if="loading" data-testid="author-profile-skeleton" aria-hidden="true">
      <div class="h-40 animate-pulse bg-slate-200 dark:bg-slate-800" />
      <div class="px-4 pb-4 text-center">
        <div class="mx-auto -mt-12 size-24 animate-pulse rounded-full bg-slate-200 ring-4 ring-white dark:bg-slate-800 dark:ring-slate-900" />
        <div class="mx-auto mt-3 h-5 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="mx-auto mt-2 h-3 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="mt-4 grid grid-cols-3 gap-2"><div v-for="n in 3" :key="n" class="space-y-1.5"><div class="mx-auto h-5 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="mx-auto h-3 w-8 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div></div>
        <div class="mt-4 grid grid-cols-2 gap-2"><div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" /><div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" /></div>
      </div>
    </div>
    <template v-else>
      <div class="relative h-40 bg-slate-100 dark:bg-slate-900">
        <img v-if="coverUrl && !failedImages.has(coverUrl)" v-image-failure="markImageFailed" data-testid="author-cover-image" class="h-full w-full object-cover" :src="coverUrl" alt="" loading="lazy" decoding="async">
        <div v-else data-testid="author-cover-fallback" class="grid h-full w-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-900 dark:text-slate-500">
          <UIcon name="i-lucide-image-off" class="size-6" />
        </div>
      </div>
      <div class="px-4 pb-5 text-center">
        <button type="button" class="block w-full text-center group cursor-pointer" :aria-label="author.nickname" @click="emit('view-author')">
          <img v-if="avatarUrl && !failedImages.has(avatarUrl)" v-image-failure="markImageFailed" data-testid="author-avatar-image" class="relative z-10 mx-auto -mt-12 size-24 rounded-full object-cover ring-4 ring-white transition-all group-hover:scale-105 group-hover:ring-blue-400 dark:ring-slate-900 dark:group-hover:ring-blue-500 shadow-md" :src="avatarUrl" :alt="author.nickname" loading="lazy" decoding="async">
          <div v-else data-testid="author-avatar-fallback" class="relative z-10 mx-auto -mt-12 grid size-24 place-items-center rounded-full bg-white text-slate-400 ring-4 ring-white transition-all group-hover:scale-105 dark:bg-slate-900 dark:text-slate-500 dark:ring-slate-900 shadow-md">
            <UIcon name="i-lucide-user" class="size-10" />
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <h2 class="text-base font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">{{ author.nickname }}</h2>
            <LevelBadge :level="author.level" size="sm" />
          </div>
        </button>

        <p
          :class="[
            'mt-2 line-clamp-2 text-xs leading-relaxed',
            author.bio ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400'
          ]"
        >{{ author.bio || '这个人很神秘，什么都没写~' }}</p>

        <div class="mt-4 grid grid-cols-3 gap-2 border-y border-slate-100 py-3 dark:border-slate-800">
          <div v-for="stat in author.stats" :key="stat.key ?? stat.label">
            <div class="font-bold text-slate-900 tabular-nums dark:text-slate-100 text-sm">{{ stat.value }}</div>
            <div class="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{{ statLabel(stat) }}</div>
          </div>
        </div>

        <div class="mt-4 grid grid-cols-2 gap-2.5">
          <md-filled-tonal-button
            v-if="isSelf"
            data-testid="author-profile-compose"
            type="button"
            class="author-cta"
            disabled
            aria-disabled="true"
          >
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
            <UIcon slot="icon" name="i-lucide-pen-square" class="size-4" />
            {{ t(`${prefix}.author.composeArticle`) || '发布文章' }}
          </md-filled-tonal-button>

          <!-- 现代精致关注按钮：已关注态为轻柔浅灰背景+勾选图标，未关注态为主色实心 -->
          <md-filled-button
            v-else
            data-testid="author-profile-follow"
            type="button"
            class="author-cta"
            :class="{ 'author-cta--tonal': author.followed }"
            :disabled="followBusy"
            :aria-pressed="author.followed ? 'true' : 'false'"
            @click="emit('follow-toggle')"
          >
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
            <UIcon slot="icon" :name="author.followed ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4" />
            {{ followLabel }}
          </md-filled-button>

          <md-filled-tonal-button
            v-if="isSelf"
            data-testid="author-profile-user-center"
            type="button"
            class="author-cta"
            @click="emit('view-user-center')"
          >
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
            <UIcon slot="icon" name="i-lucide-settings" class="size-4" />
            {{ t(`${prefix}.author.userCenter`) || '用户中心' }}
          </md-filled-tonal-button>

          <md-filled-tonal-button
            v-else
            data-testid="author-profile-message"
            type="button"
            class="author-cta"
            @click="emit('direct-message')"
          >
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
            <UIcon slot="icon" name="i-lucide-mail" class="size-4" />
            {{ t(`${prefix}.author.directMessage`) || '私信' }}
          </md-filled-tonal-button>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
/* 作者卡里是双列按钮：沿用原来的 36px 高度与 12px 字号，md-* 默认 40px/14px 会把卡片撑高 */
.author-cta {
  --md-filled-button-container-height: 2.25rem;
  --md-filled-tonal-button-container-height: 2.25rem;
  --md-filled-button-label-text-size: 0.75rem;
  --md-filled-tonal-button-label-text-size: 0.75rem;
}

/* 已关注态：保留 filled 组件的状态层与涟漪，只把容器换成 tonal 的 secondary-container */
.author-cta--tonal {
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
