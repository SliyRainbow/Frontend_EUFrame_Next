<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { VideoCardData } from '../../../types/content'

const props = defineProps<{ data: VideoCardData }>()
const coverFailed = ref(false)
const avatarFailed = ref(false)

const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const detailHref = computed(() => `/video/${encodeURIComponent(props.data.id)}`)

watch(() => props.data.coverUrl, () => {
  coverFailed.value = false
})
watch(() => props.data.avatarUrl, () => {
  avatarFailed.value = false
})
</script>

<template>
  <NuxtLink
    data-testid="video-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex flex-col gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div
      data-testid="video-card-thumb"
      class="relative aspect-video w-full overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-800"
    >
      <img
        v-if="hasCover"
        data-testid="video-card-cover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <div
        v-else
        data-testid="video-card-empty-cover"
        class="absolute inset-0 grid place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
      >
        <UIcon name="i-lucide-film" class="size-8" />
      </div>
      <span class="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/50 to-transparent" />
      <span
        data-testid="video-card-overlay"
        class="absolute bottom-1.5 left-1.5 inline-flex items-center gap-2 text-[0.625rem] font-medium text-white"
      >
        <span class="inline-flex items-center gap-0.5">
          <UIcon name="i-lucide-play" class="size-3" />{{ data.plays }}
        </span>
        <span class="inline-flex items-center gap-0.5">
          <UIcon name="i-lucide-message-square" class="size-3" />{{ data.danmaku }}
        </span>
      </span>
      <span
        data-testid="video-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] font-medium text-white tabular-nums"
      >{{ data.duration }}</span>
    </div>
    <div data-testid="video-card-content" class="flex flex-col gap-2">
      <h3
        data-testid="video-card-title"
        class="line-clamp-2 h-10 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>
      <div
        data-testid="video-card-meta"
        class="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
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
        <span class="truncate">{{ data.uploader }}</span>
        <span
          v-if="data.followed"
          data-testid="video-card-followed"
          class="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
        >已关注</span>
        <span class="ml-auto text-slate-400 dark:text-slate-500">{{ data.relativeTime }}</span>
      </div>
    </div>
  </NuxtLink>
</template>
