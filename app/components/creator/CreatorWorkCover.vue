<script setup lang="ts">
/**
 * 创作中心作品与帖子缩略封面组件。
 *
 * 统一承载创作中心总览、我的作品、我的帖子与数据排行中的封面展示：
 * - 通过 `safeImageUrl` 校验地址合法性，并结合 `vImageFailure` 处理加载失败回退（含 SSR 首屏水合前报错场景）；
 * - 当内容尚未上传封面或封面不可达时，回退为对应内容品类或帖子类型的语义图标占位；
 * - 可按需开启右下角品类微标，使有封面的列表行仍能一眼分辨视频、音乐、图集、文学、游戏或讨论/提问帖。
 */
import { computed, ref, watch } from 'vue'
import type { CreatorContentType } from '../../features/content/api/creatorDashboard'
import { CONTENT_TYPE_ICONS } from '../../features/content/presentation/typeIcons'
import { vImageFailure } from '../../utils/imageFailure'
import { safeImageUrl } from '../../utils/safeUrl'

export type CreatorCoverKind = CreatorContentType | 'FORUM' | 'QUESTION'

const COVER_TYPE_ICONS: Record<CreatorCoverKind, string> = {
  ...CONTENT_TYPE_ICONS,
  FORUM: 'i-lucide-messages-square',
  QUESTION: 'i-lucide-circle-help'
}

const props = withDefaults(defineProps<{
  coverUrl?: string | null
  type: CreatorCoverKind
  /** 缩略图规格：仪表盘紧凑行用 `sm`（72×44），主列表行用 `md`（112×64）。 */
  size?: 'sm' | 'md'
  /** 是否在有封面图时叠加右下角品类图标角标。 */
  showTypeBadge?: boolean
  testId?: string
}>(), {
  coverUrl: null,
  size: 'md',
  showTypeBadge: false,
  testId: 'creator-work-cover'
})

const failedSrc = ref('')
const safeSrc = computed(() => safeImageUrl(props.coverUrl ?? ''))
const showImage = computed(() => Boolean(safeSrc.value) && safeSrc.value !== failedSrc.value)
const typeIcon = computed(() => COVER_TYPE_ICONS[props.type])

watch(safeSrc, () => {
  failedSrc.value = ''
})

function markFailed(source: string) {
  failedSrc.value = source
}
</script>

<template>
  <span
    :data-testid="testId"
    class="relative block shrink-0 overflow-hidden border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]"
    :class="size === 'sm' ? 'h-11 w-[4.5rem] rounded-lg' : 'h-16 w-28 rounded-xl'"
  >
    <img
      v-if="showImage"
      v-image-failure="markFailed"
      :data-testid="`${testId}-img`"
      :src="safeSrc"
      alt=""
      loading="lazy"
      decoding="async"
      class="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none"
    >
    <span v-else :data-testid="`${testId}-fallback`" class="grid size-full place-items-center bg-[var(--md-sys-color-surface-container)]">
      <UIcon :name="typeIcon" :class="size === 'sm' ? 'size-4 text-[var(--md-sys-color-primary)]/80' : 'size-5 text-[var(--md-sys-color-primary)]/80'" />
    </span>
    <span
      v-if="showImage && showTypeBadge"
      class="pointer-events-none absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-md bg-black/65 text-white backdrop-blur-[2px]"
      aria-hidden="true"
    >
      <UIcon :name="typeIcon" class="size-3" />
    </span>
  </span>
</template>
