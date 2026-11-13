<script setup lang="ts">
/**
 * 图集卡。交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准）：悬停只放大图片，
 * 卡片不加深阴影；键盘聚焦给 focus-visible 描边。
 *
 * 图集分区专属的是版式：整张卡就是图片本身（按原图比例），标题与画师放在底部渐变浮层里，
 * 精细指针设备上悬停才浮现——看图墙时先看图，这是图集分区的浏览方式。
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
const detailHref = computed(() => `/gallery/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <NuxtLink
    data-testid="gallery-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group relative mb-2 block w-full overflow-hidden rounded-[var(--md-sys-shape-extra-large)] break-inside-avoid bg-[var(--ef-content-card-media)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    :style="{ aspectRatio: String(aspectRatio) }"
  >
    <img
      v-if="hasCover"
      decoding="async"
      data-testid="gallery-card-cover"
      class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
      :src="coverUrl"
      :alt="data.title"
      loading="lazy"
      @error="coverFailed = true"
    >
    <ContentCoverPlaceholder v-else kind="gallery" :title="data.title" />

    <!-- Pixiv / ArtStation 风格底部渐变浮层：标题 + 画师头像 + 赞数 -->
    <div
      data-testid="gallery-card-hover"
      class="gallery-card__overlay pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 py-2.5 text-white transition duration-200"
    >
      <h3 class="line-clamp-1 text-xs sm:text-sm font-bold leading-snug">{{ data.title }}</h3>
      <div class="mt-1 flex items-center gap-1.5 text-[11px] text-white/85">
        <img
          v-if="hasAvatar"
          decoding="async"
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
          class="grid size-4 shrink-0 place-items-center rounded-full bg-white/20 text-white/80"
        >
          <UIcon name="i-lucide-user" class="size-2.5" />
        </span>
        <span class="min-w-0 truncate">{{ data.author }}</span>
        <span data-testid="gallery-card-stats" class="ml-auto inline-flex shrink-0 items-center gap-2">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
            <span class="tabular-nums font-mono text-[10px]">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1 text-rose-300">
            <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
            <span class="tabular-nums font-mono text-[10px]">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped>
.gallery-card__overlay {
  color: #fff !important;
}

.gallery-card__overlay :where(*) {
  color: #fff !important;
}

@media (hover: hover) and (pointer: fine) {
  .gallery-card__overlay {
    opacity: 0;
    transform: translateY(20%);
  }

  .group:hover .gallery-card__overlay,
  .group:focus-within .gallery-card__overlay {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
