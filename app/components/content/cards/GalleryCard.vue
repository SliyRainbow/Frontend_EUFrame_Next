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
import { safeUrl } from '../../../composables/ui/useSafeUrl'
import type { GalleryCardData } from '../../../types/content'

const props = defineProps<{ data: GalleryCardData }>()

const ratioClass = computed(() => {
  switch (props.data.ratio) {
    case '16:9': return 'aspect-video'
    case '1:1':  return 'aspect-square'
    case '4:5':  return 'aspect-[4/5]'
  }
})

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))
const hasAvatar = computed(() => Boolean(props.data.avatarUrl && !avatarFailed.value))

const gradient = computed(() => {
  const h = props.data.thumbHue
  return `linear-gradient(135deg, hsl(${h} 65% 75%) 0%, hsl(${(h + 35) % 360} 70% 85%) 100%)`
})
</script>

<template>
  <article
    data-testid="gallery-card"
    :class="[ratioClass, 'group relative mb-2 block w-full overflow-hidden rounded-md break-inside-avoid']"
    :style="hasCover ? undefined : { background: gradient }"
  >
    <img
      v-if="hasCover"
      data-testid="gallery-card-cover"
      class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
      :src="data.coverUrl!"
      :alt="data.title"
      loading="lazy"
      @error="coverFailed = true"
    >
    <!-- 右上角放大镜：hover 才出（DA 模式）。比一直显示更克制。 -->
    <div
      class="pointer-events-none absolute right-2 top-2 inline-flex size-7 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100"
    >
      <UIcon name="i-lucide-zoom-in" class="size-3.5" />
    </div>
    <!-- hover 浮层：标题 + 作者（头像+名字，跟视频卡同款）+ 点赞/浏览。 -->
    <div
      data-testid="gallery-card-hover"
      class="pointer-events-none absolute inset-x-0 bottom-0 translate-y-1/4 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 py-2.5 text-white opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100"
    >
      <h3 class="line-clamp-1 text-sm font-bold leading-snug drop-shadow">{{ data.title }}</h3>
      <div class="mt-1 flex items-center gap-1.5 text-[11px] text-white/85">
        <img
          v-if="hasAvatar"
          data-testid="gallery-card-avatar"
          class="size-4 shrink-0 rounded-full object-cover ring-1 ring-white/40"
          :src="safeUrl(data.avatarUrl)"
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
