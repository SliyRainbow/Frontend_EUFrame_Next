<script setup lang="ts">
/**
 * 视频卡，也是内容卡片家族的**基准**。游戏、文学、图集、音乐的卡片都对齐这里：
 *
 * - 表面：底色取上下文令牌 --ef-content-card-surface（main.css），不写死某个色彩角色——
 *   卡片必须和它所在的背景有色差：放在页面上比页面高一档，放进已抬高的面板里再往上抬。
 *   主题圆角、overflow-hidden；不加边框，不加阴影，边界只靠色差。
 * - 交互：悬停只做两件事——标题变蓝、封面图放大到 1.02 倍。卡片本身不上浮、
 *   不加深阴影、不换边框色，也不在悬停时额外冒出角标；键盘聚焦给 focus-visible 描边。
 * - 无封面：ContentCoverPlaceholder（中性底 + 分区图标）。
 * - 信息区：两行标题（text-sm font-semibold）；底部是一条带上边线的信息行，
 *   依次为头像 size-5、作者、日期，右侧放统计数据。
 *
 * 普通作品卡统一使用 ContentCardTags 展示标签。媒介区按内容类型排列：视频和游戏 16:9、
 * 文学 3:4 横版书卡 + 字数/时长、音乐方形、图集按原图比例。
 * 悬停抬升、阴影与写死的底色由 tests/unit/content-card-contract.test.ts 拦截。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { VideoCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'

const props = withDefaults(defineProps<{ data: VideoCardData; rank?: number }>(), { rank: 0 })
const coverFailed = ref(false)
const avatarFailed = ref(false)

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const detailHref = computed(() => `/video/${encodeURIComponent(props.data.id)}`)

watch(coverUrl, () => {
  coverFailed.value = false
})
watch(() => props.data.avatarUrl, () => {
  avatarFailed.value = false
})
</script>

<template>
  <div
    data-testid="video-card"
    class="group relative flex h-full min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
  >
    <NuxtLink data-testid="video-card-link" :to="detailHref" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />
    <div
      data-testid="video-card-thumb"
      class="relative aspect-video w-full shrink-0 overflow-hidden rounded-md bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 dark:ring-slate-800"
    >
      <img
        v-if="hasCover"
        data-testid="video-card-cover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="video" :title="data.title" />
      <span
        v-if="rank"
        data-testid="video-card-rank"
        class="absolute left-2 top-2 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
      <!-- 时长未知就不画角标：空串的黑色小药丸、或者假的 00:00，都比没有更糟 -->
      <span
        v-if="data.duration"
        data-testid="video-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-medium text-white tabular-nums"
      >{{ data.duration }}</span>
    </div>
    <div data-testid="video-card-content" class="flex flex-1 flex-col gap-2 px-4 pb-4 pt-2">
      <h3
        data-testid="video-card-title"
        class="line-clamp-2 h-10 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>
      <ContentCardTags :tags="data.tags" />
      <div
        data-testid="video-card-meta"
        :title="data.uploader"
        class="content-card-meta mt-auto flex min-w-0 items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          data-testid="video-card-avatar"
          class="size-5 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.uploader"
          loading="lazy"
          @error="avatarFailed = true"
        >
        <span
          v-else
          data-testid="video-card-avatar-fallback"
          class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
        >
          <UIcon name="i-lucide-user" class="size-3" />
        </span>
        <span class="content-card-meta__name min-w-0 truncate">{{ data.uploader }}</span>
        <span
          v-if="data.followed"
          data-testid="video-card-followed"
          class="content-card-meta__badge shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
        >已关注</span>
        <span
          data-testid="video-card-stats"
          class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500"
        >
          <span data-testid="video-card-plays" class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.plays }}</span>
          </span>
          <span data-testid="video-card-likes" class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.likes ?? data.danmaku }}</span>
          </span>
        </span>
      </div>
    </div>
  </div>
</template>

<style src="../../../assets/css/content-card-meta.css" />
