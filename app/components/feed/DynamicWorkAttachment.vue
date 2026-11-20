<script setup lang="ts">
/**
 * 动态里的作品，对齐 B 站「投稿了视频」下面那张内嵌横卡：左封面、右标题与简介、底部数据。
 *
 * 封面按作品类型取比例——视频/图集/游戏 16:9、音乐方形、文学 3:4 书封——
 * 五种作品混在一条时间线里，比例本身就在告诉人「这是什么」。
 * 嵌在动态卡片里要比外层抬一档底色，边界照样只靠色差，不加边框与阴影（与内容卡片同一约定）。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ContentCoverPlaceholder from '../content/common/ContentCoverPlaceholder.vue'
import { formatCount, formatDurationMs } from '../../features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../features/content/model/content-feed'

const props = defineProps<{ work: ContentFeedItem; href: string }>()
const { t } = useI18n()

const coverFailed = ref(false)
watch(() => props.work.coverUrl, () => { coverFailed.value = false })

type Kind = 'video' | 'music' | 'game' | 'gallery' | 'literature'
const kind = computed<Kind>(() => ({
  VIDEO: 'video', MUSIC: 'music', GAME: 'game', GALLERY: 'gallery', LITERATURE: 'literature'
} as const)[props.work.type] ?? 'gallery')

const mediaClass = computed(() => ({
  music: 'aspect-square w-24 sm:w-28',
  literature: 'aspect-[3/4] w-20 sm:w-24',
  video: 'aspect-video w-36 sm:w-48',
  gallery: 'aspect-video w-36 sm:w-48',
  game: 'aspect-video w-36 sm:w-48'
})[kind.value])

const duration = computed(() => {
  const preview = props.work.preview
  return preview && (preview.kind === 'VIDEO' || preview.kind === 'MUSIC') ? formatDurationMs(preview.durationMs) : ''
})

/** 各类作品最有辨识度的那一行附加信息 */
const detail = computed(() => {
  const preview = props.work.preview
  if (!preview) return ''
  if (preview.kind === 'MUSIC') return preview.artist
  if (preview.kind === 'LITERATURE') return t('pages.literature.readingMinutes', { count: preview.readingMinutes })
  if (preview.kind === 'GAME') return preview.engine
  return ''
})
</script>

<template>
  <NuxtLink
    :to="href"
    data-testid="dynamic-work-attachment"
    :data-kind="kind"
    class="group flex min-w-0 gap-3 overflow-hidden rounded-2xl bg-[var(--md-sys-color-surface-container)] p-2 transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div class="relative shrink-0 overflow-hidden rounded-xl bg-[var(--ef-content-card-media)]" :class="mediaClass">
      <img
        v-if="work.coverUrl && !coverFailed"
        decoding="async"
        :src="work.coverUrl"
        :alt="work.title"
        loading="lazy"
        class="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else :kind="kind" :title="work.title" />
      <span
        v-if="duration"
        data-testid="dynamic-work-duration"
        class="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-medium tabular-nums text-white"
      >{{ duration }}</span>
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-1 py-1 pr-1">
      <h3
        data-testid="dynamic-work-title"
        class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ work.title }}</h3>
      <p v-if="work.summary" class="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {{ work.summary }}
      </p>
      <p class="mt-auto flex min-w-0 items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500">
        <span v-if="detail" class="min-w-0 truncate">{{ detail }}</span>
        <span class="inline-flex shrink-0 items-center gap-1">
          <UIcon name="i-lucide-eye" class="size-3" />
          <span class="tabular-nums">{{ formatCount(work.viewCount) }}</span>
        </span>
      </p>
    </div>
  </NuxtLink>
</template>
