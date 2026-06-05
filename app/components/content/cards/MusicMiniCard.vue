<script setup lang="ts">
/**
 * 音乐"封面卡"形态：方封面 + 标题 + "歌手 · 专辑" + 右下角时长徽章。
 *
 * 用在两处：
 *   - 音乐分区的"精选"网格（[music.vue](../../../pages/music.vue)）
 *   - 首页瀑布流的音乐槽（通过 [HomeFeedCard](./HomeFeedCard.vue) 路由）
 *
 * 不复用 [MusicTrackCard](./MusicTrackCard.vue)——后者是榜单"行"形态
 * （rank + 单行标题 + 时长），放进瀑布流会和周围"封面占主体"的卡片格格不入。
 *
 * 封面失败时按 coverHue 渐变兜底，跟 [MusicTrackCard](./MusicTrackCard.vue)
 * 同色逻辑保持系列内一致。
 */
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../mocks/sample-content'

const props = defineProps<{ data: MusicTrackData }>()

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))

const gradient = computed(() => {
  const h = props.data.coverHue
  return `linear-gradient(135deg, hsl(${h} 65% 55%) 0%, hsl(${(h + 50) % 360} 70% 45%) 100%)`
})
</script>

<template>
  <a
    data-testid="music-mini-card"
    href="#"
    class="group flex flex-col gap-1.5"
  >
    <div
      data-testid="music-mini-card-cover"
      class="relative aspect-square w-full overflow-hidden rounded-md ring-1 ring-slate-100 transition group-hover:ring-blue-200 dark:ring-slate-800"
      :style="hasCover ? undefined : { background: gradient }"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <!-- 时长徽章：右下角胶囊。主图不缺时浮在图上，缺图时浮在渐变上，
           信息密度跟视频卡保持一致。 -->
      <span
        data-testid="music-mini-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white backdrop-blur-sm"
      >{{ data.duration }}</span>
    </div>
    <div
      data-testid="music-mini-card-title"
      class="truncate text-sm font-medium text-slate-900 group-hover:text-blue-600 dark:text-slate-100"
    >{{ data.title }}</div>
    <div
      data-testid="music-mini-card-meta"
      class="truncate text-xs text-slate-500 dark:text-slate-400"
    >{{ data.artist }} · {{ data.album }}</div>
  </a>
</template>
