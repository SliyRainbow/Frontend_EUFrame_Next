<script setup lang="ts">
/**
 * 视频作品卡，复用统一的卡片表面、封面占位、标签和作者信息。
 *
 * 封面保持视频比例，标签支持展开；悬停和键盘聚焦遵循共享卡片交互规范。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { VideoCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

const props = withDefaults(defineProps<{ data: VideoCardData, rank?: number }>(), { rank: 0 })
const { t } = useI18n()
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
    class="group relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
  >
    <NuxtLink data-testid="video-card-link" :to="detailHref" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />
    <div
      data-testid="video-card-thumb"
      class="relative aspect-video w-full shrink-0 overflow-hidden rounded-md bg-[var(--ef-content-card-media)]"
    >
      <img
        v-if="hasCover"
        v-image-failure="() => { coverFailed = true }"
        decoding="async"
        data-testid="video-card-cover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
      >
      <ContentCoverPlaceholder v-else kind="video" :title="data.title" />
      <span
        v-if="rank"
        data-testid="video-card-rank"
        class="absolute left-2 top-2 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
      <!-- 仅在存在有效媒体时长时渲染时长角标 -->
      <span
        v-if="data.duration"
        data-testid="video-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-medium text-white tabular-nums"
      >{{ data.duration }}</span>
    </div>
    <div data-testid="video-card-content" class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
      <h3
        data-testid="video-card-title"
        :title="data.title"
        class="min-w-0 truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >
        {{ data.title }}
      </h3>
      <ContentCardSummary data-testid="video-card-summary" :text="data.summary" />
      <ContentCardTags :tags="data.tags" class="mt-1.5" />
      <div
        data-testid="video-card-meta"
        :title="data.uploader"
        class="content-card-meta mt-auto flex min-w-0 items-center gap-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          v-image-failure="() => { avatarFailed = true }"
          decoding="async"
          data-testid="video-card-avatar"
          class="size-5 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.uploader"
          loading="lazy"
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
        >{{ t('video.detail.author.followed') }}</span>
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
