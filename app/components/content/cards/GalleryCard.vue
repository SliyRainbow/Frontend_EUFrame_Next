<script setup lang="ts">
/**
 * 图集分区专属卡。DeviantArt chromeless tile 风格：
 *   - 卡片本体 = 一张图，无白底、无下方标题区、无 ring
 *   - 标题 / 作者 / 点赞 / 浏览全部走 hover 浮层（DA 模式：默认只看图）
 *   - 右上角持续可见小放大镜图标（DA 标志性"hover preview"提示）
 *
 * 跟之前 Pixiv 风格的区别：Pixiv 卡底有持续的标题 + 作者行，DA 没有。
 * 用户拿 DA 截图明确指了"chromeless"方向，所以这里彻底去掉卡底。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GalleryCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ data: GalleryCardData }>()

const MIN_CARD_RATIO = 0.65
const MAX_CARD_RATIO = 1.8

const aspectRatio = computed(() => {
  const width = Number(props.data.coverWidth)
  const height = Number(props.data.coverHeight)
  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
    return Math.min(MAX_CARD_RATIO, Math.max(MIN_CARD_RATIO, width / height))
  }
  if (!props.data.coverUrl) return 4 / 5
  switch (props.data.ratio) {
    case '1:1': return 1
    case '4:5': return 4 / 5
    default: return 16 / 9
  }
})

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))
</script>

<template>
  <article
    data-testid="gallery-card"
    class="group relative mb-2 block w-full overflow-hidden rounded-md break-inside-avoid bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
    :style="{ aspectRatio: String(aspectRatio) }"
  >
    <img
      v-if="hasCover"
      data-testid="gallery-card-cover"
      class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
      :src="coverUrl"
      :alt="data.title"
      loading="lazy"
      @error="coverFailed = true"
    >
    <ContentCoverPlaceholder v-else kind="gallery" :title="data.title" />
    <!-- 右上角放大镜：hover 才出（DA 模式）。比一直显示更克制。 -->
    <div
      class="gallery-card__zoom pointer-events-none absolute right-2 top-2 hidden size-7 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100"
    >
      <UIcon name="i-lucide-zoom-in" class="size-3.5" />
    </div>
    <!-- hover 浮层：标题 + 作者（头像+名字，跟视频卡同款）+ 点赞/浏览。 -->
    <div
      data-testid="gallery-card-hover"
      class="gallery-card__overlay pointer-events-none absolute inset-x-0 bottom-0 bg-black/70 px-3 py-2.5 text-white transition duration-200"
    >
      <h3 class="line-clamp-1 text-sm font-bold leading-snug">{{ data.title }}</h3>
      <div class="mt-1 flex items-center gap-1.5 text-[11px] text-white/85">
        <img
          v-if="hasAvatar"
          data-testid="gallery-card-avatar"
          class="size-4 shrink-0 rounded-full object-cover ring-1 ring-white/40"
          :src="avatarUrl"
          :alt="data.author"
          loading="lazy"
          @error="avatarFailed = true"
        >
        <span
          v-else
          data-testid="gallery-card-avatar-fallback"
          class="grid size-4 shrink-0 place-items-center rounded-full bg-white/15 text-white/80 ring-1 ring-white/30"
        >
          <UIcon name="i-lucide-user" class="size-2.5" />
        </span>
        <span class="truncate">{{ data.author }}</span>
        <span class="ml-auto inline-flex items-center gap-1">
          <UIcon name="i-lucide-heart" class="size-3" />
          <span class="tabular-nums">{{ data.likes }}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-eye" class="size-3" />
          <span class="tabular-nums">{{ data.views }}</span>
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.gallery-card__overlay {
  background-color: rgb(0 0 0 / 72%) !important;
  color: #fff !important;
}

.gallery-card__overlay :where(*) {
  color: #fff !important;
}

@media (hover: hover) and (pointer: fine) {
  .gallery-card__zoom {
    display: inline-flex;
  }

  .gallery-card__overlay {
    opacity: 0;
    transform: translateY(25%);
  }

  .group:hover .gallery-card__overlay,
  .group:focus-within .gallery-card__overlay {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
