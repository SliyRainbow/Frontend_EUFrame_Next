<script setup lang="ts">
/**
 * 游戏卡片重构（严格遵循 Material Design 3 规范与去同质化理念）：
 *   - 结构：16:9 横版游戏主视觉图 + MD3 语义化表面容器（surface-container-low），与视频/文学/图库形成清晰媒介分工，不与图库海报撞车；
 *   - 去除原本空旷冗长、无人阅读的大段文字简介，高度大幅紧凑化；
 *   - 信息层级：
 *     1. 16:9 封面：微内封描边，可选 rank 名次徽章（MD-tonal 毛玻璃小药丸），悬浮游戏互动微光；
 *     2. 标题区：加粗紧凑游戏名（line-clamp-1），字重自信；
 *     3. 玩法类型微胶囊：主分类/核心标签高亮（如 RPG、视觉小说），副标签素雅；
 *     4. 底部微条：开发者（头像+名称）居左，浏览与点赞热度居右，带极简细分隔线。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GameCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{
  data: GameCardData
  rank?: number
}>(), {
  rank: 0
})

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 3))
const detailHref = computed(() => `/games/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <NuxtLink
    data-testid="game-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex h-full min-w-0 flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] border border-slate-200/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-md hover:border-slate-300 dark:border-slate-800/80 dark:hover:border-slate-700"
  >
    <!-- 16:9 游戏主视觉图 -->
    <div
      data-testid="game-card-thumb"
      class="game-card-media relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
    >
      <img
        v-if="hasCover"
        data-testid="game-card-cover"
        class="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="game" :title="data.title" />

      <!-- MD-tonal 规范名次角标（若有） -->
      <span
        v-if="rank"
        data-testid="game-card-rank"
        class="absolute left-2 top-2 z-10 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur shadow-xs"
      >{{ String(rank).padStart(2, '0') }}</span>

      <!-- 游戏专属悬浮启动指示器（右下角微光药丸） -->
      <div class="pointer-events-none absolute bottom-2 right-2 z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
        <span class="inline-flex size-6.5 items-center justify-center rounded-full bg-slate-950/75 text-white shadow-xs backdrop-blur-xs">
          <UIcon name="i-lucide-gamepad-2" class="size-3.5" />
        </span>
      </div>
    </div>

    <!-- 紧凑信息区：标题 + 标签胶囊 + 底部开发者/热度 -->
    <div class="flex flex-1 flex-col justify-between p-3.5">
      <div>
        <h2
          data-testid="game-card-title"
          class="line-clamp-1 text-[15px] font-bold tracking-tight text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >{{ data.title }}</h2>

        <!-- 游戏玩法分类胶囊：统一采用品牌高亮微胶囊样式 -->
        <div
          v-if="visibleTags.length > 0"
          data-testid="game-card-tags"
          class="mt-2 flex flex-wrap items-center gap-1.5"
        >
          <span
            v-for="tag in visibleTags"
            :key="tag"
            class="rounded-md bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 text-[11px] font-semibold text-[var(--md-sys-color-on-primary-container)]"
          >{{ tag }}</span>
        </div>
      </div>

      <!-- 底部开发者与热度 -->
      <div
        data-testid="game-card-meta"
        class="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-800/80 dark:text-slate-500"
      >
        <span class="inline-flex min-w-0 items-center gap-1.5">
          <img
            v-if="hasAvatar"
            data-testid="game-card-avatar"
            class="size-4 shrink-0 rounded-full object-cover"
            :src="avatarUrl"
            :alt="data.author"
            loading="lazy"
            @error="avatarFailed = true"
          >
          <span
            v-else
            data-testid="game-card-avatar-fallback"
            class="grid size-4 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
          >
            <UIcon name="i-lucide-user" class="size-2.5" />
          </span>
          <span class="truncate font-medium text-slate-600 dark:text-slate-300">{{ data.author }}</span>
        </span>

        <span class="inline-flex shrink-0 items-center gap-2.5">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3" />
            <span class="tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3" />
            <span class="tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped>
[data-testid="game-card"] {
  --game-card-radius: var(--md-sys-shape-extra-large);
  --game-card-media-inset: 0px;
}

.game-card-media,
.game-card-media > img,
.game-card-media > :deep(*) {
  border-radius: max(0px, calc(var(--game-card-radius) - var(--game-card-media-inset)));
}
</style>
