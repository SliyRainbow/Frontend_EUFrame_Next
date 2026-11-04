<script setup lang="ts">
/**
 * 内容卡片没有封面时的统一空状态：中性底色上一枚分区图标。
 *
 * 五个分区的卡片共用这一个，而不是各画各的——文学卡以前有一套按标题哈希配色、
 * 再把标题印在"书衣"上的方案，标题就在封面旁边，印一遍是重复信息，
 * 也和其它分区的空封面对不上。
 */
import { computed } from 'vue'

type ContentCoverKind = 'video' | 'music' | 'game' | 'gallery' | 'literature'

const props = defineProps<{
  kind: ContentCoverKind
  title: string
}>()

const icon = computed(() => ({
  video: 'i-lucide-film',
  music: 'i-lucide-music-2',
  game: 'i-lucide-gamepad-2',
  gallery: 'i-lucide-image-off',
  literature: 'i-lucide-book-open'
})[props.kind])
</script>

<template>
  <div
    data-testid="content-cover-placeholder"
    class="absolute inset-0 grid place-items-center text-slate-400 dark:text-slate-500"
    role="img"
    :aria-label="title"
  >
    <UIcon :name="icon" class="size-8" />
  </div>
</template>
